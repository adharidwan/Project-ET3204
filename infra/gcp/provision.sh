#!/usr/bin/env bash
# Buat jaringan, alamat IP, dan VM untuk TranscribeFlow. Aman dijalankan ulang.
#   ./infra/gcp/provision.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
source infra/gcp/config.sh

gc services enable compute.googleapis.com iap.googleapis.com

echo "== jaringan $NET"
gc compute networks describe "$NET" >/dev/null 2>&1 || gc compute networks create "$NET" --subnet-mode=custom
gc compute networks subnets describe "$NET" --region "$REGION" >/dev/null 2>&1 ||
  gc compute networks subnets create "$NET" --network "$NET" --region "$REGION" --range 10.10.0.0/24
gc compute firewall-rules describe "$NET-web" >/dev/null 2>&1 ||
  gc compute firewall-rules create "$NET-web" --network "$NET" --allow tcp:80,tcp:443 --source-ranges 0.0.0.0/0
# SSH hanya lewat IAP: harus login akun Google yang berhak, port 22 tidak terbuka ke internet
gc compute firewall-rules describe "$NET-ssh-iap" >/dev/null 2>&1 ||
  gc compute firewall-rules create "$NET-ssh-iap" --network "$NET" --allow tcp:22 --source-ranges 35.235.240.0/20

echo "== alamat IP $IP_NAME"
gc compute addresses describe "$IP_NAME" --region "$REGION" >/dev/null 2>&1 ||
  gc compute addresses create "$IP_NAME" --region "$REGION"

echo "== server $VM ($MACHINE, $ZONE)"
# tanpa service account: aplikasi tidak butuh akses ke API Google Cloud
gc compute instances describe "$VM" --zone "$ZONE" >/dev/null 2>&1 ||
  gc compute instances create "$VM" --zone "$ZONE" --machine-type "$MACHINE" \
    --image-family ubuntu-2404-lts-amd64 --image-project ubuntu-os-cloud \
    --boot-disk-size "${DISK_GB}GB" --boot-disk-type pd-balanced \
    --network "$NET" --subnet "$NET" --address "$IP_NAME" \
    --no-service-account --no-scopes \
    --shielded-secure-boot --shielded-vtpm --shielded-integrity-monitoring

echo "== selesai. Alamat web nanti: https://$(site_host)"
