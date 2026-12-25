FROM python:3.10-slim AS runtime

WORKDIR /app

ENV VARIETES_MODELE=/models/olivesmart_varietes_ensemble.joblib \
    VARIETES_GRPC_ADDRESS=[::]:50053 \
    HF_HOME=/cache

COPY requirements.txt ./
RUN pip install --no-cache-dir torch torchvision --extra-index-url https://download.pytorch.org/whl/cpu \
    && pip install --no-cache-dir -r requirements.txt

COPY . ./
RUN python -m grpc_tools.protoc -I. --python_out=. --grpc_python_out=. variety.proto

EXPOSE 50053

CMD ["python", "worker.py"]

FROM runtime AS bundled
COPY --from=weights /olivesmart_varietes_ensemble.joblib /models/olivesmart_varietes_ensemble.joblib
RUN --mount=type=bind,from=hf,target=/source python - <<'PY'
from pathlib import Path
from shutil import copyfile
for repo, files in [
    ("imageomics--bioclip-2", ["open_clip_config.json", "open_clip_model.safetensors"]),
    ("timm--vit_large_patch14_reg4_dinov2.lvd142m", ["config.json", "model.safetensors"]),
    ("timm--vit_large_patch16_dinov3.lvd1689m", ["config.json", "model.safetensors"]),
]:
    root = Path("/source/hub") / ("models--" + repo)
    revision = (root / "refs/main").read_text().strip()
    if len(revision) != 40 or not all(c in "0123456789abcdef" for c in revision):
        raise ValueError(repo)
    dest = Path("/cache/hub") / root.name
    (dest / "refs").mkdir(parents=True)
    (dest / "refs/main").write_text(revision)
    snapshot = Path("snapshots") / revision
    (dest / snapshot).mkdir(parents=True)
    for name in files:
        copyfile(root / snapshot / name, dest / snapshot / name)
PY
ENV HF_HUB_OFFLINE=1

FROM runtime AS standalone
