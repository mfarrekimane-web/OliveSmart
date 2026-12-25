FROM python:3.13-slim-bookworm AS runtime

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    YOLO_CONFIG_DIR=/tmp/ultralytics \
    YOLO_AUTOINSTALL=false \
    OMP_NUM_THREADS=4 \
    OLIVESMART_MODEL_PATH=/models/best.pt \
    OLIVESMART_GRPC_ADDRESS=0.0.0.0:50051 \
    OLIVESMART_HTTP_HOST=0.0.0.0

RUN apt-get update \
    && apt-get install -y --no-install-recommends libgl1 libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --system --create-home worker

WORKDIR /app
COPY comptage/requirements.txt comptage/requirements-worker.txt ./
COPY segmentation/requirements.txt requirements-segmentation.txt
RUN python -m pip install --no-cache-dir torch torchvision --index-url https://download.pytorch.org/whl/cpu \
    && python -m pip install --no-cache-dir -r requirements-worker.txt -r requirements-segmentation.txt minio==7.2.20

COPY comptage/counting.proto comptage/predire.py comptage/worker.py comptage/client_grpc.py ./
COPY segmentation/segmentation.proto segmentation/predict.py segmentation/serve.py ./
RUN python -m grpc_tools.protoc -I. --python_out=. --grpc_python_out=. counting.proto segmentation.proto

USER worker
EXPOSE 50051 50052 8000
HEALTHCHECK --interval=30s --timeout=3s --start-period=30s \
    CMD ["python", "-c", "from os import getenv; from urllib.request import urlopen; urlopen('http://127.0.0.1:' + getenv('OLIVESMART_HTTP_PORT', '8000') + '/health', timeout=2).close()"]
CMD ["python", "worker.py"]

FROM runtime AS bundled
COPY modeles/best.pt /models/best.pt
COPY modeles/unet_resnet34.pt /segmentation-models/unet_resnet34.pt
ENV OLIVESMART_SEGMENTATION_WEIGHTS=/segmentation-models/unet_resnet34.pt

FROM runtime AS standalone
