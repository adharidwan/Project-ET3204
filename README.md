# TranscribeFlow

Transkrip dan subtitle otomatis untuk rekaman kuliah, rapat, dan webinar. Tugas besar ET3204 Layanan Tersambung dan Komputasi Awan.

Unggah audio/video → masuk antrean → worker (faster-whisper, opsional pisah pembicara) → unduh `.txt`, `.srt`, `.vtt`. Biaya dihitung per menit audio dalam kredit.

Dokumen: [PRD](docs/PRD.md) · [Arsitektur](docs/ARCHITECTURE.md) · [Userflow](docs/USERFLOW.md) · [Bisnis](docs/BUSINESS.md) · [Desain](docs/DESIGN.md) · [Backlog](docs/BACKLOG.md)

## Isi repo

| Folder | Isi |
|---|---|
| `web/` | React + TypeScript (Vite). Hasil build disajikan oleh `api` |
| `api/` | FastAPI: akun, kredit, pembayaran, job, unduhan |
| `worker/` | ffprobe/ffmpeg, faster-whisper, pisah pembicara (sherpa-onnx) |
| `shared/` | Kode bersama: tarif & aturan kredit, akses Azure Storage, status job |
| `scripts/` | Akun demo, tambah kredit, uji beban, rekaman contoh |
| `tests/` | Tes aturan + alur api terhadap Azurite |

## Jalankan di lokal (Docker)

```powershell
docker compose up --build
docker compose exec api python scripts/seed_demo.py --samples
```

Buka http://localhost:8000. Build pertama worker mengunduh model whisper `base`, `small`, `medium` (±2 GB). Untuk build lebih cepat:

```powershell
$env:WHISPER_MODELS="base small"; docker compose up --build
```

## Akun demo

`scripts/seed_demo.py` membuat akun demo dengan 500 kredit tambahan. Email dan kata sandinya tertulis di bagian atas berkas itu (bisa diganti lewat `DEMO_EMAIL` / `DEMO_PASSWORD`). Opsi `--samples` memasukkan rekaman contoh dua orang ke antrean, sehingga dasbor langsung berisi transkrip dengan label Pembicara 1 dan 2.

Tanpa kunci Midtrans, pembelian paket berjalan dalam **mode simulasi**: kredit langsung masuk tanpa pembayaran. Isi `MIDTRANS_SERVER_KEY` dan `MIDTRANS_CLIENT_KEY` (sandbox) untuk memakai popup Snap.

## Jalankan tanpa Docker (untuk mengembangkan)

```powershell
docker run -d --name tf-azurite -p 10000:10000 -p 10001:10001 -p 10002:10002 mcr.microsoft.com/azure-storage/azurite azurite --blobHost 0.0.0.0 --queueHost 0.0.0.0 --tableHost 0.0.0.0 --skipApiVersionCheck --loose
py -3.12 -m venv .venv; .venv\Scripts\pip install -r requirements-dev.txt
.venv\Scripts\python -m worker.download_models
.venv\Scripts\python -m uvicorn api.main:app --reload --port 8000
.venv\Scripts\python -m worker.main
cd web; npm install; npm run dev
```

Web dev di http://localhost:5173 (panggilan `/api` diteruskan ke port 8000). Butuh `ffmpeg` dan `ffprobe` di PATH.

## Tes

```powershell
.venv\Scripts\python -m pytest -q tests
```

Butuh Azurite berjalan. Tes memakai tabel dan antrean dengan nama acak, jadi tidak mengganggu data lokal.

## Deploy ke Azure

Butuh Azure CLI yang sudah `az login`, Git Bash, dan Docker Desktop menyala (image dibangun di laptop karena langganan Azure for Students menolak `az acr build`).

```bash
bash infra/provision.sh              # sekali: resource group, storage, ACR, Container Apps env
SEED_DEMO=1 bash infra/deploy.sh     # build + push image, buat/perbarui api dan worker, akun demo
SKIP_WORKER_BUILD=1 bash infra/deploy.sh   # hanya perbarui api (image worker ±2 GB)
bash infra/destroy.sh                # hapus semuanya
```

Storage dan ACR di `indonesiacentral`, Container Apps di `eastasia` (`indonesiacentral` sedang menolak environment baru yang mendukung Jobs). Ganti lewat `LOCATION=...` dan `ENV_LOCATION=...`. Ringkasan kecepatan proses per model: `python scripts/rtf_report.py` (pakai `STORAGE_CONNECTION_STRING` untuk data di Azure).

## Deploy ke Google Cloud (satu VM)

Cadangan saat langganan Azure tidak bisa dipakai. Semua container jalan di satu VM Jakarta (`e2-standard-4`) dengan HTTPS dari Caddy; Azurite menggantikan Azure Storage. Butuh `gcloud` yang sudah login dan Git Bash.

```bash
bash infra/gcp/provision.sh    # sekali: jaringan, alamat IP, VM
bash infra/gcp/deploy.sh       # kirim kode, bangun image di VM, jalankan
```

Berbeda dari Azure, jumlah worker tetap (2) dan VM dibayar selama menyala, kira-kira Rp86 ribu per hari. Hentikan VM saat tidak dipakai; datanya tetap ada:

```bash
gcloud compute instances stop tf-vm --zone asia-southeast2-a --project transcribe-flow-et
gcloud compute instances start tf-vm --zone asia-southeast2-a --project transcribe-flow-et
```

## Tarif

| Pilihan | Model | Kredit per menit |
|---|---|---|
| Cepat | whisper `base` | 0,5 |
| Standar | whisper `small` | 1 |
| Akurat | whisper `medium` | 2 |
| + Pisahkan pembicara | sherpa-onnx | +0,5 |

Biaya = `ceil(menit × tarif)`, minimal 1. Ubah di `shared/pricing.py` atau env `TF_RATES="cepat=5,standar=10,akurat=20,pisah=5"` (persepuluhan kredit).
