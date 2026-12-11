# Nama resource dan pengaturan bersama untuk provision.sh dan deploy.sh.
# Semua bisa ditimpa lewat environment, contoh: LOCATION=eastasia ./infra/provision.sh

# Git Bash di Windows mengubah argumen yang diawali "/" (mis. resource ID "/subscriptions/...")
# menjadi path Windows. Matikan konversi itu.
export MSYS_NO_PATHCONV=1
# Catatan: Azure Storage menolak permintaan ber-kunci kalau jam komputer meleset >15 menit
# ("Authentication failure"). Pastikan jam Windows tersinkron sebelum menjalankan skrip ini.

# Region yang diizinkan langganan Azure for Students tim:
# japanwest, eastasia, indonesiacentral, indiasouthcentral, centralindia
LOCATION="${LOCATION:-indonesiacentral}"
RG="${RG:-rg-transcribeflow}"
# Container Apps di region terpisah: indonesiacentral menolak environment baru non-Express
# (ManagedEnvironmentCapacityError, Des 2026), sedangkan mode Express tidak mendukung Jobs.
# Storage dan ACR tetap di $LOCATION.
ENV_LOCATION="${ENV_LOCATION:-eastasia}"

SUB_ID="$(az account show --query id -o tsv)"
# akhiran unik per langganan, karena nama storage account dan ACR harus unik global
SUFFIX="${SUFFIX:-$(printf %s "$SUB_ID" | md5sum | cut -c1-6)}"
STORAGE="${STORAGE:-sttf${SUFFIX}}"
ACR="${ACR:-acrtf${SUFFIX}}"
LAW="${LAW:-law-transcribeflow}"
ENV_NAME="${ENV_NAME:-cae-transcribeflow}"
API_APP="${API_APP:-tf-api}"
WORKER_JOB="${WORKER_JOB:-tf-worker}"
QUEUE="${QUEUE:-transcribe-jobs}"

# worker: 1 eksekusi per pesan (ARCHITECTURE §10 menyebut maks. 5)
# Kuota Azure for Students: 10 vCPU per region. 4 worker x 2 vCPU + API (maks. 2 x 0,5) = 9.
MAX_WORKERS="${MAX_WORKERS:-4}"
WORKER_CPU="${WORKER_CPU:-2}"

# batas biaya bulanan resource group; kredit Azure for Students US$100 per tahun
BUDGET_USD="${BUDGET_USD:-20}"
WORKER_MEMORY="${WORKER_MEMORY:-4Gi}"
# model yang di-bake ke image worker; tanpa medium image ±1 GB lebih kecil
WHISPER_MODELS="${WHISPER_MODELS:-base small medium}"

storage_conn() {
  az storage account show-connection-string -n "$STORAGE" -g "$RG" --query connectionString -o tsv
}
