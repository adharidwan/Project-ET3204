#!/usr/bin/env bash
# Kirim kode ke VM, bangun image di sana, lalu jalankan. Jalankan provision.sh dulu.
#   ./infra/gcp/deploy.sh
# Rahasia dibuat di VM pada deploy pertama dan disimpan di /opt/transcribeflow/.env (hanya root).
set -euo pipefail
cd "$(dirname "$0")/../.."
source infra/gcp/config.sh
HOST="$(site_host)"

echo "== kirim kode"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
# berkas yang dilacak git + yang baru dan tidak diabaikan; .claude dan ref tidak ikut
git ls-files -z --cached --others --exclude-standard -- api shared worker web scripts infra/gcp .dockerignore |
  tar --null -T - -czf "$TMP/src.tgz"
gc compute scp --zone "$ZONE" --tunnel-through-iap "$(cygpath -m "$TMP/src.tgz" 2>/dev/null || echo "$TMP/src.tgz")" "$VM:src.tgz"

echo "== bangun dan jalankan di VM"
vm_ssh "tar -xzOf src.tgz infra/gcp/remote.sh > remote.sh && sudo bash remote.sh $HOST && rm -f remote.sh"
echo "== selesai: https://$HOST"
