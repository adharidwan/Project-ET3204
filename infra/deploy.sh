#!/usr/bin/env bash
# Build image dengan Docker lokal, push ke ACR, lalu buat/perbarui `api` (Container App) dan `worker` (Container Apps Job + KEDA).
#   ./infra/deploy.sh                    # build api + worker, deploy keduanya
#   SKIP_WORKER_BUILD=1 ./infra/deploy.sh   # hanya build ulang api (image worker besar)
#   SEED_DEMO=1 ./infra/deploy.sh        # sekalian buat akun demo + rekaman contoh
#
# Secret opsional (jangan ditulis di repo): MIDTRANS_SERVER_KEY, MIDTRANS_CLIENT_KEY, JWT_SECRET
set -euo pipefail
cd "$(dirname "$0")/.."
source infra/config.sh

TAG="${TAG:-$(git rev-parse --short HEAD)-$(date +%m%d%H%M)}"
REGISTRY="$ACR.azurecr.io"
API_IMAGE="$REGISTRY/transcribeflow-api:$TAG"
WORKER_IMAGE="$REGISTRY/transcribeflow-worker:$TAG"
CONN="$(storage_conn)"
ACR_USER="$(az acr credential show -n "$ACR" --query username -o tsv)"
ACR_PASS="$(az acr credential show -n "$ACR" --query 'passwords[0].value' -o tsv)"

# Langganan Azure for Students menolak ACR Tasks (az acr build: TasksOperationsNotAllowed),
# jadi image dibangun dengan Docker di mesin ini lalu di-push. Butuh Docker Desktop menyala.
docker info >/dev/null 2>&1 || { echo "Docker belum menyala. Buka Docker Desktop dulu." >&2; exit 1; }
az acr login -n "$ACR" -o none

echo "== build + push image api"
docker build -t "$API_IMAGE" -f api/Dockerfile .
docker push "$API_IMAGE"
if [[ -z "${SKIP_WORKER_BUILD:-}" ]]; then
  echo "== build + push image worker (model Whisper + sherpa-onnx ikut dibakar, unggahan ±2 GB)"
  docker build -t "$WORKER_IMAGE" -f worker/Dockerfile --build-arg WHISPER_MODELS="$WHISPER_MODELS" .
  docker push "$WORKER_IMAGE"
else
  WORKER_IMAGE="$(az containerapp job show -n "$WORKER_JOB" -g "$RG" --query 'properties.template.containers[0].image' -o tsv)"
fi

# ---------- api ----------
SECRETS=("storage-conn=$CONN")
ENVS=(
  "STORAGE_CONNECTION_STRING=secretref:storage-conn"
  "JWT_SECRET=secretref:jwt-secret"
  "COOKIE_SECURE=true"
  "QUEUE_NAME=$QUEUE"
)
if [[ -n "${MIDTRANS_SERVER_KEY:-}" ]]; then
  SECRETS+=("midtrans-server=$MIDTRANS_SERVER_KEY")
  ENVS+=("MIDTRANS_SERVER_KEY=secretref:midtrans-server" "MIDTRANS_CLIENT_KEY=${MIDTRANS_CLIENT_KEY:-}")
fi
[[ -n "${TF_RATES:-}" ]] && ENVS+=("TF_RATES=$TF_RATES")

echo "== api: $API_APP"
if az containerapp show -n "$API_APP" -g "$RG" -o none 2>/dev/null; then
  # JWT lama dipertahankan supaya pengguna tidak keluar sendiri setiap deploy
  [[ -n "${JWT_SECRET:-}" ]] && SECRETS+=("jwt-secret=$JWT_SECRET")
  az containerapp secret set -n "$API_APP" -g "$RG" --secrets "${SECRETS[@]}" -o none
  az containerapp update -n "$API_APP" -g "$RG" --image "$API_IMAGE" --set-env-vars "${ENVS[@]}" -o none
else
  SECRETS+=("jwt-secret=${JWT_SECRET:-$(openssl rand -hex 32)}")
  az containerapp create -n "$API_APP" -g "$RG" --environment "$ENV_NAME" \
    --image "$API_IMAGE" --registry-server "$REGISTRY" --registry-username "$ACR_USER" --registry-password "$ACR_PASS" \
    --target-port 8000 --ingress external \
    --min-replicas "${API_MIN_REPLICAS:-0}" --max-replicas 2 --cpu 0.5 --memory 1Gi \
    --secrets "${SECRETS[@]}" --env-vars "${ENVS[@]}" -o none
fi
FQDN="$(az containerapp show -n "$API_APP" -g "$RG" --query properties.configuration.ingress.fqdn -o tsv)"
# browser mengunggah langsung ke Blob dari domain ini
az containerapp update -n "$API_APP" -g "$RG" --set-env-vars "BLOB_CORS_ORIGINS=https://$FQDN" -o none

# ---------- worker ----------
echo "== worker: $WORKER_JOB (Container Apps Job, KEDA azure-queue, maks. $MAX_WORKERS)"
WENVS=(
  "STORAGE_CONNECTION_STRING=secretref:storage-conn"
  "WORKER_MODE=once"
  "QUEUE_NAME=$QUEUE"
  "VISIBILITY_TIMEOUT=5400"
  "CPU_THREADS=$WORKER_CPU"
)
[[ -n "${TF_RATES:-}" ]] && WENVS+=("TF_RATES=$TF_RATES")
if az containerapp job show -n "$WORKER_JOB" -g "$RG" -o none 2>/dev/null; then
  az containerapp job secret set -n "$WORKER_JOB" -g "$RG" --secrets "storage-conn=$CONN" -o none
  az containerapp job update -n "$WORKER_JOB" -g "$RG" --image "$WORKER_IMAGE" --set-env-vars "${WENVS[@]}" -o none
else
  az containerapp job create -n "$WORKER_JOB" -g "$RG" --environment "$ENV_NAME" \
    --trigger-type Event --replica-timeout 5400 --replica-retry-limit 0 \
    --replica-completion-count 1 --parallelism 1 \
    --min-executions 0 --max-executions "$MAX_WORKERS" --polling-interval 10 \
    --scale-rule-name antrean --scale-rule-type azure-queue \
    --scale-rule-metadata "accountName=$STORAGE" "queueName=$QUEUE" "queueLength=1" "queueLengthStrategy=visibleonly" \
    --scale-rule-auth "connection=storage-conn" \
    --image "$WORKER_IMAGE" --registry-server "$REGISTRY" --registry-username "$ACR_USER" --registry-password "$ACR_PASS" \
    --cpu "$WORKER_CPU" --memory "$WORKER_MEMORY" \
    --secrets "storage-conn=$CONN" --env-vars "${WENVS[@]}" -o none
fi

if [[ -n "${SEED_DEMO:-}" ]]; then
  echo "== akun demo"
  PY="python"; [[ -x .venv/Scripts/python ]] && PY=".venv/Scripts/python"; [[ -x .venv/bin/python ]] && PY=".venv/bin/python"
  STORAGE_CONNECTION_STRING="$CONN" "$PY" scripts/seed_demo.py --samples
fi

echo "== selesai: https://$FQDN"
