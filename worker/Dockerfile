# Image `worker`: ffmpeg + faster-whisper + sherpa-onnx, model di-bake ke image supaya
# eksekusi Container Apps Job tidak perlu mengunduh model tiap kali menyala.
#   docker build -f worker/Dockerfile -t transcribeflow-worker .
#   docker build -f worker/Dockerfile --build-arg WHISPER_MODELS="base small" ...   # image lebih kecil

FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 MODELS_DIR=/models HF_HUB_DISABLE_TELEMETRY=1
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY worker/requirements.txt worker/requirements.txt
RUN pip install --no-cache-dir -r worker/requirements.txt
COPY shared/ shared/
COPY worker/ worker/
ARG WHISPER_MODELS="base small medium"
RUN WHISPER_MODELS="$WHISPER_MODELS" python -m worker.download_models
ENV HF_HUB_OFFLINE=1
CMD ["python", "-m", "worker.main"]
