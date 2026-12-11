#!/usr/bin/env bash
# Hapus SEMUA resource TranscribeFlow (resource group beserta isinya). Tidak bisa dibatalkan.
#   ./infra/destroy.sh
set -euo pipefail
cd "$(dirname "$0")/.."
source infra/config.sh
read -r -p "Hapus resource group $RG beserta semua data di dalamnya? Ketik nama grupnya untuk lanjut: " answer
[[ "$answer" == "$RG" ]] || { echo "dibatalkan"; exit 1; }
az group delete -n "$RG" --yes --no-wait
echo "penghapusan $RG berjalan di latar belakang"
