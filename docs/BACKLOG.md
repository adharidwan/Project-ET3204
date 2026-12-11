# Backlog — TranscribeFlow

> Per **10 Des 2026** (diperbarui setelah backend selesai di branch `feat/backend`). Sumber: [PRD §6 & §11](PRD.md#6-fitur), [ARCHITECTURE](ARCHITECTURE.md).
>
> Peran mengikuti PRD §11: **A** = infra Azure + worker, **B** = api, **C** = web + uji & laporan. Kolom *Hari* = target dari jadwal PRD.
> Status: ✅ selesai dan diuji di lokal · 🟡 kode ada, belum diuji sungguhan · ⬜ belum.

## Ringkasan

Yang sudah jalan di lokal (Azurite atau `docker compose`): daftar/masuk, saldo + riwayat, beli paket (mode simulasi), unggah langsung ke Blob lewat SAS, antrean, worker (ffprobe → potong kredit → faster-whisper → pisah pembicara), transkrip di web, unduh `.txt/.srt/.vtt`, hapus job, akun demo.

Yang tersisa terutama **infra Azure** (BL-24..27), **kunci Midtrans sandbox** (BL-16), dan **uji + bahan laporan** (BL-28, BL-30..33).

## Urutan kerja yang tersisa

```
BL-24 cek kuota ─▶ BL-25 provision.sh ─▶ BL-26 deploy.sh ─▶ BL-30 uji di Azure ─▶ BL-29/32 uji beban + grafik
BL-16 akun Midtrans ─▶ BL-19 pasang URL notifikasi (setelah BL-26)
BL-28 ukur RTF ─▶ finalkan tarif & paket ─▶ BL-33 BUSINESS.md
BL-31 rekaman uji + WER (bisa paralel kapan saja)
```

## 1. Fondasi repo & lingkungan lokal

| ID | Item | Peran | Hari | Status |
|---|---|---|---|---|
| BL-01 | `shared/`: status job, kode error, aturan kredit, path Blob, akses Table Storage | B | Rab 10 | ✅ |
| BL-02 | `docker-compose.yml`: `api` + `worker` + Azurite; `.env.example`; `.env` di `.gitignore` | B | Rab 10 | ✅ |
| BL-03 | Kerangka `api/` (FastAPI): `/healthz`, sajikan `web/dist`, Dockerfile multi-stage (Node build web, Python jalan) | B | Rab 10 | ✅ |

## 2. Akun & kredit (api)

| ID | Item | Peran | Hari | Status |
|---|---|---|---|---|
| BL-04 | Daftar/masuk/keluar/`me`: bcrypt, JWT di cookie `HttpOnly`+`SameSite=Lax` (`Secure` lewat `COOKIE_SECURE`); bonus 15 kredit | B | Rab 10 | ✅ |
| BL-05 | Saldo idempoten dengan RowKey tetap + ETag; tidak pernah minus (diuji 6 potongan bersamaan) | B | Kam 11 | ✅ |
| BL-06 | `GET /api/credits/packages`, `GET /api/credits/transactions`, `GET /api/config` | B | Kam 11 | ✅ |

## 3. Job (api)

| ID | Item | Peran | Hari | Status |
|---|---|---|---|---|
| BL-07 | `POST /api/jobs`: format, ukuran, model, pembicara, saldo ≥ perkiraan → URL SAS tulis-saja 1 jam | B | Kam 11 | ✅ |
| BL-08 | `POST /api/jobs/{id}/submit`: blob ada → `queued` → pesan antrean | B | Kam 11 | ✅ |
| BL-09 | Daftar, detail, transkrip; job orang lain → 404; `awaiting_upload` > 1 jam → `UPLOAD_EXPIRED` | B | Kam 11–Jum 12 | ✅ |
| BL-10 | Unduh `.txt/.srt/.vtt` dibentuk dari `segments.json`, dengan label pembicara | B | Jum 12 | ✅ |
| BL-10b | `DELETE /api/jobs/{id}` + tombol hapus di halaman job | B | Min 14 | ✅ |

## 4. Worker

| ID | Item | Peran | Hari | Status |
|---|---|---|---|---|
| BL-11 | Ambil pesan (sembunyi 90 menit), pesan ganda aman, status `processing` | A | Kam 11 | ✅ |
| BL-12 | `ffprobe`: rusak / tanpa audio / > 60 menit → `failed` tanpa potong kredit | A | Kam 11 | ✅ |
| BL-13 | Potong kredit sebelum transkripsi; saldo kurang → `INSUFFICIENT_CREDIT` | A | Jum 12 | ✅ |
| BL-14 | `ffmpeg` → WAV 16 kHz → faster-whisper → `segments.json` → `completed`; catat `rtf` per job | A | Kam 11 | ✅ |
| BL-15 | `dequeue_count` > 3 → `PROCESSING_FAILED` + refund; error lain dicoba ulang 30 detik kemudian; Dockerfile dengan model di-bake | A | Jum 12 | ✅ (jalur refund belum dipicu sungguhan) |

## 5. Pilihan model & pisah pembicara (baru)

| ID | Item | Peran | Status |
|---|---|---|---|
| BL-36 | Pilihan model Cepat/Standar/Akurat (`base`/`small`/`medium`) dengan tarif berbeda; tarif bisa disetel lewat `TF_RATES` | A, B, C | ✅ (Akurat/`medium` belum dicoba di lokal) |
| BL-37 | Pisah pembicara dengan sherpa-onnx; label Pembicara 1, 2, …; jumlah otomatis atau 2–6; +0,5 kredit/menit | A, C | ✅ (rekaman uji 2 suara: 11/11 kalimat benar) |
| BL-38 | Akun demo + rekaman contoh: `scripts/seed_demo.py --samples` | B | ✅ |
| BL-39 | Uji pisah pembicara di rekaman Bahasa Indonesia sungguhan (rapat/wawancara 2–3 orang) | C | ⬜ |

## 6. Pembayaran Midtrans (sandbox)

| ID | Item | Peran | Hari | Status |
|---|---|---|---|---|
| BL-16 | Daftar akun Midtrans sandbox; isi `MIDTRANS_SERVER_KEY` dan `MIDTRANS_CLIENT_KEY` (secret, bukan di repo) | C | Rab 10 | ⬜ |
| BL-17 | `POST /api/credits/orders` → `snap_token`; VA hanya Reguler/Pro. Tanpa kunci: mode simulasi | B | Jum 12 | 🟡 (simulasi ✅, Snap belum diuji) |
| BL-18 | `GET /api/credits/orders/{id}`: Status API, top-up sekali, jumlah bayar dicocokkan | B | Jum 12 | 🟡 |
| BL-19 | `POST /api/payments/midtrans/notify` dengan `signature_key`; pasang URL notifikasi setelah deploy | B | Sab 13 | 🟡 |

## 7. Web

| ID | Item | Peran | Hari | Status |
|---|---|---|---|---|
| BL-20 | `web/src/lib/api.ts` memakai endpoint asli | C | Rab 10–Kam 11 | ✅ |
| BL-21 | Penjaga sesi (401 → `/masuk`), saldo dari `GET /api/me` | C | Rab 10 | ✅ |
| BL-22 | Unggah ke SAS dengan progres, submit, polling 5 detik; pilihan model + pisah pembicara + hitungan kredit | C | Kam 11–Jum 12 | ✅ |
| BL-23 | Halaman kredit: popup Snap bila mode Midtrans, simulasi bila tidak | C | Jum 12 | 🟡 (simulasi ✅) |
| BL-34 | Putuskan: ilustrasi isometrik di halaman aplikasi dikurangi atau dibiarkan | C | — | ⬜ |
| BL-35 | Harga di landing dibaca dari `GET /api/config`, bukan ditulis tetap | C | — | ⬜ (Could) |
| BL-40 | Landing & bagian harga menyebut pilihan model dan pisah pembicara | C | — | ✅ |

## 8. Infra Azure

| ID | Item | Peran | Hari | Status |
|---|---|---|---|---|
| BL-24 | Cek kuota vCPU Container Apps di Azure for Students: 10 vCPU di `indonesiacentral`, worker diturunkan ke maks. 4 | A | Rab 10 | ✅ |
| BL-25 | `infra/provision.sh`: resource group, Storage (container, antrean, tabel, lifecycle 7 hari), ACR, Container Apps env + Log Analytics | A | Rab 10 | ✅ |
| BL-26 | `infra/deploy.sh`: build & push image; `api` (HTTP, min 0/max 2, secret, `COOKIE_SECURE=true`); `worker` sebagai Container Apps Job + KEDA `azure-queue` (maks. 4, `WORKER_MODE=once`, timeout 90 menit). Build pakai Docker lokal karena ACR Tasks ditolak langganan. Live di `eastasia` | A | Sab 13 | ✅ |
| BL-27 | Budget alert di Cost Management | A | Min 14 | ⬜ |
| BL-41 | Jalankan `scripts/seed_demo.py --samples` terhadap storage Azure untuk akun demo saat presentasi (jalan otomatis lewat `SEED_DEMO=1`; 2 contoh selesai di Azure, RTF 0,05 cepat / 0,31 standar+pisah) | A | Sab 13 | ✅ |

Catatan ukuran image worker: dengan `base small medium` ±2 GB. Kalau tarikan image di Container Apps terlalu lambat, build dengan `--build-arg WHISPER_MODELS="base small"` dan sembunyikan pilihan Akurat.

## 9. Uji & bahan laporan

| ID | Item | Peran | Hari | Status |
|---|---|---|---|---|
| BL-28 | Ukur RTF tiap model (kolom `rtf` di tabel `jobs`), finalkan tarif & paket di PRD/ARCHITECTURE/BUSINESS dan web. Rekap: `scripts/rtf_report.py` | A, C | Kam 11 | 🟡 |
| BL-29 | `scripts/grant_credits.py` dan `scripts/loadtest.py` | A | Sab 13 | ✅ (loadtest belum dijalankan ke Azure) |
| BL-30 | Uji alur penuh di Azure, termasuk bayar sandbox. Antrean → KEDA → worker → hasil sudah jalan; login + unggah lewat UI dan bayar belum | C | Sab 13 | 🟡 |
| BL-31 | 3 rekaman uji (kuliah ID, berisik, EN) + transkrip manual → hitung WER | C | Sab 13–Min 14 | ⬜ |
| BL-32 | Grafik elastisitas (antrean vs eksekusi worker) dari uji beban + screenshot | A, C | Min 14 | ⬜ |
| BL-33 | Perbarui BUSINESS.md dengan biaya per menit dan RTF nyata, termasuk tarif per model | C | Min 14 | ⬜ |

## Kalau waktu mepet

Dikorbankan duluan (PRD §11): notifikasi Midtrans (BL-19) → Midtrans diganti mode simulasi yang sudah ada → pilihan Akurat (image lebih kecil).

**Tidak boleh dikorbankan:** `api` dan `worker` terpisah, antrean, autoscaling KEDA, login, potong kredit berbasis durasi.
