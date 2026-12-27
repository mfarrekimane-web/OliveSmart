"""Segment crowns from the counting job's MinIO image."""

import logging
import os
from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
from pathlib import Path
from urllib.parse import urlsplit
from uuid import UUID

import cv2
import grpc
import numpy as np
import torch
from minio import Minio
from minio.error import S3Error
from PIL import Image

import segmentation_pb2
import segmentation_pb2_grpc
from predict import load_model, predict_mask

MAX_BYTES = 20 * 1024 * 1024
MAX_PIXELS = 30_000_000
LOG = logging.getLogger(__name__)


class SegmentationService(segmentation_pb2_grpc.SegmentationServiceServicer):
    def __init__(self, storage, bucket, weights):
        self.storage = storage
        self.bucket = bucket
        self.device = torch.device("cpu")
        self.model = load_model(Path(weights), self.device)

    def SegmentCrowns(self, request, context):
        try:
            job_id = str(UUID(request.job_id))
        except ValueError:
            context.abort(grpc.StatusCode.INVALID_ARGUMENT, "Identifiant de job invalide.")
        if not request.parcel_id.strip() or request.image_object_key != job_id + "/image":
            context.abort(grpc.StatusCode.INVALID_ARGUMENT, "Image du job attendue.")

        try:
            source = self.storage.get_object(self.bucket, request.image_object_key)
            try:
                content = source.read(MAX_BYTES + 1)
            finally:
                source.close()
                source.release_conn()
        except S3Error as error:
            if error.code == "NoSuchKey":
                context.abort(grpc.StatusCode.NOT_FOUND, "Photo du comptage introuvable.")
            LOG.exception("Lecture de l'image MinIO")
            context.abort(grpc.StatusCode.UNAVAILABLE, "Stockage des images indisponible.")
        if len(content) > MAX_BYTES:
            context.abort(grpc.StatusCode.RESOURCE_EXHAUSTED, "Image supérieure à 20 Mio.")

        try:
            with Image.open(BytesIO(content), formats=["JPEG", "PNG"]) as photo:
                width, height = photo.size
                if width * height > MAX_PIXELS:
                    context.abort(grpc.StatusCode.INVALID_ARGUMENT, "Image supérieure à 30 mégapixels.")
                rgb = np.asarray(photo.convert("RGB"))
        except (OSError, Image.DecompressionBombError):
            context.abort(grpc.StatusCode.INVALID_ARGUMENT, "Photo JPEG ou PNG illisible.")

        mask_key = job_id + "/crown-mask.png"
        try:
            mask = predict_mask(self.model, rgb, self.device, aerial_photo=True)
            success, png = cv2.imencode(".png", mask)
            if not success:
                raise OSError("Encodage PNG impossible")
            self.storage.put_object(self.bucket, mask_key, BytesIO(png.tobytes()), png.nbytes, "image/png")
        except Exception:
            LOG.exception("Production du masque pour le job %s", job_id)
            context.abort(grpc.StatusCode.INTERNAL, "Production du masque impossible.")

        return segmentation_pb2.SegmentCrownsResponse(
            parcel_id=request.parcel_id, job_id=job_id, mask_object_key=mask_key,
            image_width=width, image_height=height,
        )


def register_segmentation(server, weights):
    endpoint = urlsplit(os.environ.get("OLIVESMART_MINIO_ENDPOINT", "http://minio:9000"))
    storage = Minio(
        endpoint.netloc,
        access_key=os.environ.get("OLIVESMART_MINIO_USERNAME", "olivesmart"),
        secret_key=os.environ.get("OLIVESMART_MINIO_PASSWORD", "olivesmart-dev-password"),
        secure=endpoint.scheme == "https",
    )
    service = SegmentationService(storage, os.environ.get("OLIVESMART_MINIO_BUCKET", "olivesmart-detections"), weights)
    segmentation_pb2_grpc.add_SegmentationServiceServicer_to_server(service, server)


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    with ThreadPoolExecutor(max_workers=1) as pool:
        server = grpc.server(pool)
        register_segmentation(server, os.environ["OLIVESMART_SEGMENTATION_WEIGHTS"])
        server.add_insecure_port(os.environ.get("OLIVESMART_SEGMENTATION_ADDRESS", "127.0.0.1:50052"))
        server.start()
        LOG.info("Segmentation gRPC prête")
        server.wait_for_termination()
