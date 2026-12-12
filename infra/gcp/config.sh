# Nama resource dan pengaturan bersama untuk provision.sh dan deploy.sh di Google Cloud.
# Semua bisa ditimpa lewat environment, contoh: MACHINE=e2-standard-2 ./infra/gcp/provision.sh
export CLOUDSDK_CORE_DISABLE_PROMPTS=1

PROJECT="${PROJECT:-transcribe-flow-et}"
REGION="${REGION:-asia-southeast2}" # Jakarta
ZONE="${ZONE:-asia-southeast2-a}"
VM="${VM:-tf-vm}"
NET="${NET:-tf-net}"
IP_NAME="${IP_NAME:-tf-ip}"
MACHINE="${MACHINE:-e2-standard-4}" # 4 vCPU, RAM 16 GB
DISK_GB="${DISK_GB:-50}"

# nama proyek selalu ditulis eksplisit supaya proyek lain di akun yang sama tidak tersentuh
gc() { gcloud --project "$PROJECT" "$@"; }
vm_ssh() { gc compute ssh "$VM" --zone "$ZONE" --tunnel-through-iap --command "$1"; }
site_host() {
  local ip
  ip="$(gc compute addresses describe "$IP_NAME" --region "$REGION" --format='value(address)' | tr -d '\r')"
  echo "${ip//./-}.sslip.io" # DNS gratis yang mengarah ke IP di dalam namanya
}
