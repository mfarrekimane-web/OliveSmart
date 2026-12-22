"""Expose le comptage OliveSmart en gRPC et l'état du worker en HTTP."""

import logging
import os
from concurrent.futures import ThreadPoolExecutor
from contextlib import asynccontextmanager
from io import BytesIO
from pathlib import Path

import grpc
import uvicorn
from fastapi import FastAPI
from PIL import Image
from PIL.Image import open as ouvrir_image
from ultralytics import YOLO

import counting_pb2
import counting_pb2_grpc
from predire import SEUIL_CONFIANCE, compter_oliviers

MAX_IMAGE_BYTES = 20 * 1024 * 1024
MAX_IMAGE_PIXELS = 30_000_000
LOG = logging.getLogger(__name__)


class CountingService(counting_pb2_grpc.CountingServiceServicer):
    def __init__(self, modele, appareil):
        self.modele = modele
        self.appareil = appareil

    def CountTrees(self, request, context):
        grille = request.grid if request.HasField("grid") else 3
        seuil = request.confidence_threshold if request.HasField("confidence_threshold") else SEUIL_CONFIANCE
        if grille not in (1, 3) or not 0 < seuil <= 1:
            context.abort(grpc.StatusCode.INVALID_ARGUMENT, "Grille 1 ou 3 et seuil entre 0 exclu et 1 inclus.")
        if not request.image:
            context.abort(grpc.StatusCode.INVALID_ARGUMENT, "L'image est vide.")
        if len(request.image) > MAX_IMAGE_BYTES:
            context.abort(grpc.StatusCode.RESOURCE_EXHAUSTED, "Image trop volumineuse (20 Mio maximum).")

        try:
            with ouvrir_image(BytesIO(request.image), formats=["JPEG", "PNG"]) as fichier:
                largeur, hauteur = fichier.size
                if min(largeur, hauteur) < grille or largeur * hauteur > MAX_IMAGE_PIXELS:
                    context.abort(grpc.StatusCode.INVALID_ARGUMENT, "Dimensions incompatibles avec la grille ou supérieures à 30 mégapixels.")
                image = fichier.convert("RGB")
        except (OSError, Image.DecompressionBombError):
            context.abort(grpc.StatusCode.INVALID_ARGUMENT, "Fichier JPEG ou PNG illisible.")

        try:
            resultat = compter_oliviers(image, self.modele, seuil, grille, self.appareil)
        except Exception:
            LOG.exception("Échec de l'inférence YOLO")
            context.abort(grpc.StatusCode.INTERNAL, "Le comptage a échoué.")

        detections = []
        for detection in resultat["detections"]:
            x_min, y_min, x_max, y_max = detection["boite_xyxy"]
            detections.append(counting_pb2.Detection(
                x_min=x_min, y_min=y_min, x_max=x_max, y_max=y_max,
                confidence=detection["confiance"],
            ))
        return counting_pb2.CountTreesResponse(
            count=resultat["nombre_oliviers"],
            image_width=largeur,
            image_height=hauteur,
            tile_count=resultat["nombre_tuiles"],
            detections=detections,
        )


@asynccontextmanager
async def lifespan(app):
    poids = Path(os.environ.get("OLIVESMART_MODEL_PATH", "/models/best.pt"))
    if not poids.is_file() or poids.suffix.lower() not in (".pt", ".onnx"):
        raise RuntimeError(f"Fichier YOLO .pt ou .onnx introuvable : {poids}")

    appareil = os.environ.get("OLIVESMART_DEVICE", "cpu")
    modele = YOLO(str(poids), task="detect")
    # YOLO accepte maintenant cette configuration aussi au premier chargement ONNX.
    modele.overrides["device"] = appareil
    if modele.names != {0: "olive_tree"}:
        raise RuntimeError("Le modèle doit avoir la seule classe olive_tree.")

    adresse = os.environ.get("OLIVESMART_GRPC_ADDRESS", "127.0.0.1:50051")
    with ThreadPoolExecutor(max_workers=1) as pool, ThreadPoolExecutor(max_workers=1) as segmentation_pool:
        serveur = grpc.server(
            pool,
            options=[("grpc.max_receive_message_length", MAX_IMAGE_BYTES + 1024)],
            maximum_concurrent_rpcs=1,
        )
        counting_pb2_grpc.add_CountingServiceServicer_to_server(
            CountingService(modele, appareil), serveur,
        )
        segmentation_weights = os.environ.get("OLIVESMART_SEGMENTATION_WEIGHTS")
        segmentation_server = None
        if segmentation_weights and Path(segmentation_weights).is_file():
            from serve import register_segmentation

            segmentation_server = grpc.server(segmentation_pool)
            register_segmentation(segmentation_server, segmentation_weights)
            segmentation_address = os.environ.get("OLIVESMART_SEGMENTATION_ADDRESS", "127.0.0.1:50052")
            segmentation_server.add_insecure_port(segmentation_address)
        elif segmentation_weights:
            LOG.warning("Poids U-Net absents, segmentation indisponible : %s", segmentation_weights)
        serveur.add_insecure_port(adresse)
        serveur.start()
        LOG.info("Comptage gRPC prêt sur %s", adresse)
        try:
            if segmentation_server:
                segmentation_server.start()
                LOG.info("Segmentation gRPC prête sur %s", segmentation_address)
            yield
        finally:
            if segmentation_server:
                segmentation_server.stop(grace=15).wait()
            serveur.stop(grace=15).wait()


app = FastAPI(title="OliveSmart – Worker de comptage", lifespan=lifespan)


@app.get("/health")
async def health():
    return {"status": "ok"}


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    uvicorn.run(
        app,
        host=os.environ.get("OLIVESMART_HTTP_HOST", "127.0.0.1"),
        port=int(os.environ.get("OLIVESMART_HTTP_PORT", "8000")),
    )
