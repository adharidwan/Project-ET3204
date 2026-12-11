#!/usr/bin/env bash
# Buat semua resource Azure sekali saja (ARCHITECTURE §4.15). Aman dijalankan ulang.
#   az login
#   ./infra/provision.sh
set -euo pipefail
cd "$(dirname "$0")/.."
source infra/config.sh

echo "== langganan: $(az account show --query name -o tsv), region: $LOCATION (Container Apps: $ENV_LOCATION), resource group: $RG"

az extension add --name containerapp --upgrade --only-show-errors -y >/dev/null

echo "== daftarkan resource provider"
for p in Microsoft.App Microsoft.OperationalInsights Microsoft.ContainerRegistry Microsoft.Storage; do
  az provider register -n "$p" --wait >/dev/null
done

echo "== resource group"
az group create -n "$RG" -l "$LOCATION" -o none

echo "== storage account $STORAGE (Blob + Queue + Table)"
az storage account create -n "$STORAGE" -g "$RG" -l "$LOCATION" \
  --sku Standard_LRS --kind StorageV2 --min-tls-version TLS1_2 \
  --allow-blob-public-access false -o none
CONN="$(storage_conn)"
for c in uploads results; do
  az storage container create -n "$c" --connection-string "$CONN" -o none
done
az storage queue create -n "$QUEUE" --connection-string "$CONN" -o none
for t in users credits orders jobs; do
  az storage table create -n "$t" --connection-string "$CONN" -o none
done

echo "== lifecycle: berkas asli dihapus 7 hari setelah diunggah"
POLICY='{"rules":[{"enabled":true,"name":"hapus-unggahan-7-hari","type":"Lifecycle","definition":{"actions":{"baseBlob":{"delete":{"daysAfterModificationGreaterThan":7}}},"filters":{"blobTypes":["blockBlob"],"prefixMatch":["uploads/"]}}}]}'
az storage account management-policy create --account-name "$STORAGE" -g "$RG" --policy "$POLICY" -o none

echo "== container registry $ACR"
az acr create -n "$ACR" -g "$RG" -l "$LOCATION" --sku Basic --admin-enabled true -o none

echo "== Log Analytics + Container Apps environment"
az monitor log-analytics workspace create -g "$RG" -n "$LAW" -l "$LOCATION" -o none
LAW_ID="$(az monitor log-analytics workspace show -g "$RG" -n "$LAW" --query customerId -o tsv)"
LAW_KEY="$(az monitor log-analytics workspace get-shared-keys -g "$RG" -n "$LAW" --query primarySharedKey -o tsv)"
if ! az containerapp env show -n "$ENV_NAME" -g "$RG" -o none 2>/dev/null; then
  # Azure CLI baru membuat env "Express" secara bawaan, dan mode itu tidak mendukung Jobs.
  az containerapp env create -n "$ENV_NAME" -g "$RG" -l "$ENV_LOCATION" --environment-mode WorkloadProfiles \
    --logs-workspace-id "$LAW_ID" --logs-workspace-key "$LAW_KEY" -o none
fi

echo "== budget alert US\$$BUDGET_USD/bulan untuk $RG (email ke pemegang role Owner)"
BUDGET_START="$(date -u +%Y-%m-01)"
BUDGET_END="$(( $(date -u +%Y) + 1 ))-$(date -u +%m)-01"
az rest --method put -o none \
  --url "https://management.azure.com/subscriptions/$SUB_ID/resourceGroups/$RG/providers/Microsoft.Consumption/budgets/tf-budget-bulanan?api-version=2023-05-01" \
  --body "{\"properties\":{\"category\":\"Cost\",\"amount\":$BUDGET_USD,\"timeGrain\":\"Monthly\",
    \"timePeriod\":{\"startDate\":\"${BUDGET_START}T00:00:00Z\",\"endDate\":\"${BUDGET_END}T00:00:00Z\"},
    \"notifications\":{
      \"aktual50\":{\"enabled\":true,\"operator\":\"GreaterThanOrEqualTo\",\"threshold\":50,\"thresholdType\":\"Actual\",\"contactRoles\":[\"Owner\"]},
      \"aktual80\":{\"enabled\":true,\"operator\":\"GreaterThanOrEqualTo\",\"threshold\":80,\"thresholdType\":\"Actual\",\"contactRoles\":[\"Owner\"]},
      \"prakiraan100\":{\"enabled\":true,\"operator\":\"GreaterThanOrEqualTo\",\"threshold\":100,\"thresholdType\":\"Forecasted\",\"contactRoles\":[\"Owner\"]}}}}" \
  || echo "(budget gagal dibuat; buat manual di Cost Management)"

echo "== kuota Container Apps di $ENV_LOCATION"
az rest --method get \
  --url "https://management.azure.com/subscriptions/$SUB_ID/providers/Microsoft.App/locations/$ENV_LOCATION/usages?api-version=2024-03-01" \
  --query "value[?contains(name.value,'Cores')].{kuota:name.value,terpakai:currentValue,batas:limit}" -o table || true
echo "Worker butuh $MAX_WORKERS x $WORKER_CPU vCPU = $((MAX_WORKERS * WORKER_CPU)) vCPU saat beban penuh."

echo "== selesai. Lanjut: ./infra/deploy.sh"
