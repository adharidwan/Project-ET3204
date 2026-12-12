#!/usr/bin/env bash
# Dijalankan di VM oleh deploy.sh sebagai root. Argumen: nama host situs.
set -euo pipefail
HOST="${1:?nama host kosong}"
SRC_TGZ="$PWD/src.tgz"
BASE=/opt/transcribeflow

if ! command -v docker >/dev/null; then
  # VM baru masih menjalankan apt sendiri; tunggu kuncinya
  export DEBIAN_FRONTEND=noninteractive
  cloud-init status --wait >/dev/null || true
  apt-get -o DPkg::Lock::Timeout=300 update -q
  apt-get -o DPkg::Lock::Timeout=300 install -y -q docker.io docker-compose-v2 docker-buildx
fi
systemctl enable --now docker

install -d -m 755 "$BASE"
rm -rf "$BASE/src.new"
mkdir "$BASE/src.new"
tar -xzf "$SRC_TGZ" -C "$BASE/src.new" --no-same-owner
rm -rf "$BASE/src"
mv "$BASE/src.new" "$BASE/src"
rm -f "$SRC_TGZ"

# rahasia dibuat sekali lalu dipertahankan; mengganti STORAGE_* membuat data lama tidak terbaca
if [[ ! -f "$BASE/.env" ]]; then
  umask 077
  {
    echo "STORAGE_ACCOUNT=tf$(openssl rand -hex 6)"
    echo "STORAGE_KEY=$(openssl rand -base64 64 | tr -d '\n')"
    echo "JWT_SECRET=$(openssl rand -hex 32)"
    echo "SITE_HOST=$HOST"
  } > "$BASE/.env"
fi
sed -i "s/^SITE_HOST=.*/SITE_HOST=$HOST/" "$BASE/.env"

cd "$BASE/src/infra/gcp"
dc() { docker compose --env-file "$BASE/.env" -f compose.yml "$@"; }
dc build
dc up -d --remove-orphans
dc up -d --force-recreate caddy # Caddyfile di-mount; pastikan versi terbaru terbaca
docker image prune -f >/dev/null
dc ps
