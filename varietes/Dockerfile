FROM python:3.10-slim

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
