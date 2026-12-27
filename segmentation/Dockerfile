FROM python:3.13-slim-bookworm AS runtime

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    OMP_NUM_THREADS=2 \
    OLIVESMART_SEGMENTATION_WEIGHTS=/models/unet_resnet34.pt \
    OLIVESMART_SEGMENTATION_ADDRESS=0.0.0.0:50052

RUN apt-get update \
    && apt-get install -y --no-install-recommends libgl1 libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --system --create-home worker

WORKDIR /app
COPY segmentation/requirements.txt segmentation/requirements-worker.txt ./
RUN python -m pip install --no-cache-dir torch torchvision --index-url https://download.pytorch.org/whl/cpu \
    && python -m pip install --no-cache-dir -r requirements-worker.txt

COPY segmentation/segmentation.proto segmentation/predict.py segmentation/serve.py ./
RUN python -m grpc_tools.protoc -I. --python_out=. --grpc_python_out=. segmentation.proto

USER worker
EXPOSE 50052
CMD ["python", "serve.py"]

FROM scratch AS weights
COPY modeles/unet_resnet34.pt /unet_resnet34.pt

FROM runtime AS bundled
COPY --from=weights /unet_resnet34.pt /models/unet_resnet34.pt
