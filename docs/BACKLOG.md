# Backlog — TranscribeFlow

> Per **11 Des 2026** (diperbarui setelah PR #1 di-merge ke `main` dan aplikasi live di Azure). Sumber: [PRD §6 & §11](PRD.md#6-fitur), [ARCHITECTURE](ARCHITECTURE.md).
>
> Peran mengikuti PRD §11: **A** = infra Azure + worker, **B** = api, **C** = web + uji & laporan. Kolom *Hari* = target dari jadwal PRD.
> Status: ✅ selesai dan diuji · 🟡 kode ada, belum diuji sungguhan · ⬜ belum.

## Ringkasan

**Live:** https://tf-api.purplesand-cd1862a3.eastasia.azurecontainerapps.io (akun demo: lihat header `scripts/seed_demo.py`).

Sudah jalan di Azure: web + api (min 1 replika), antrean → KEDA → worker (Container Apps Job, maks. 4) → transkrip dengan pisah pembicara. Dua rekaman contoh selesai di Azure (Cepat RTF 0,05; Standar + pisah pembicara RTF 0,31). Sudah jalan di lokal: semua alur termasuk beli paket mode simulasi dan model Akurat.

**Yang belum:**

1. **Uji lewat UI di Azure**: masuk, unggah, unduh (BL-30).
2. **Midtrans sandbox**: butuh akun dan kunci (BL-16..19, BL-23).
3. **Bahan laporan**: RTF lengkap, WER, grafik elastisitas, BUSINESS.md (BL-28, BL-31..33).
4. **Kendali biaya**: budget alert, kembalikan API ke min 0 setelah demo (BL-27, BL-44).

## Urutan kerja yang tersisa

```
BL-30 uji UI di Azure ─▶ BL-29 loadtest ke Azure ─▶ BL-32 grafik elastisitas
BL-16 akun Midtrans ─▶ BL-19 pasang URL notifikasi ─▶ BL-30 bayar sandbox
BL-28 ukur RTF (Akurat di Azure) ─▶ finalkan tarif & paket ─▶ BL-33 BUSINESS.md
BL-31 rekaman uji + WER, BL-39 pisah pembicara Bahasa Indonesia (paralel kapan saja)
BL-27 budget alert (sekarang, sebelum uji beban)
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
| BL-15 | `dequeue_count` > 3 → `PROCESSING_FAILED` + refund; error lain dicoba ulang 30 detik kemudian; Dockerfile dengan model di-bake | A | Jum 12 | 🟡 (jalur refund belum pernah terpicu sungguhan) |
| BL-43 | Waktu mulai worker pertama: tiap eksekusi Job menarik image ±2 GB lintas region (ACR Jakarta → Container Apps Hong Kong). Uji awal ±1,5 menit sampai selesai untuk rekaman 45 detik. Ukur dengan rekaman panjang; kalau mengganggu, perkecil image (tanpa `medium`) | A | — | ⬜ |

## 5. Pilihan model & pisah pembicara

| ID | Item | Peran | Status |
|---|---|---|---|
| BL-36 | Pilihan model Cepat/Standar/Akurat (`base`/`small`/`medium`) dengan tarif berbeda; tarif bisa disetel lewat `TF_RATES` | A, B, C | ✅ (Akurat diuji di `docker compose`, belum di Azure) |
| BL-37 | Pisah pembicara dengan sherpa-onnx; label Pembicara 1, 2, …; jumlah otomatis atau 2–6; +0,5 kredit/menit | A, C | ✅ (lokal 11/11 kalimat benar; Azure 2 pembicara benar) |
| BL-38 | Akun demo + rekaman contoh: `scripts/seed_demo.py --samples` | B | ✅ |
| BL-39 | Uji pisah pembicara di rekaman Bahasa Indonesia sungguhan (rapat/wawancara 2–3 orang) | C | ⬜ |

## 6. Pembayaran Midtrans (sandbox)

| ID | Item | Peran | Hari | Status |
|---|---|---|---|---|
| BL-16 | Daftar akun Midtrans sandbox; jalankan `MIDTRANS_SERVER_KEY=... MIDTRANS_CLIENT_KEY=... SKIP_WORKER_BUILD=1 bash infra/deploy.sh` (kunci jadi secret Container Apps, bukan di repo) | C | Rab 10 | ⬜ |
| BL-17 | `POST /api/credits/orders` → `snap_token`; VA hanya Reguler/Pro. Tanpa kunci: mode simulasi | B | Jum 12 | 🟡 (simulasi ✅, Snap belum diuji) |
| BL-18 | `GET /api/credits/orders/{id}`: Status API, top-up sekali, jumlah bayar dicocokkan | B | Jum 12 | 🟡 |
| BL-19 | `POST /api/payments/midtrans/notify` dengan `signature_key`; pasang URL notifikasi `https://<domain>/api/payments/midtrans/notify` di dasbor Midtrans | B | Sab 13 | 🟡 |

## 7. Web

| ID | Item | Peran | Hari | Status |
|---|---|---|---|---|
| BL-20 | `web/src/lib/api.ts` memakai endpoint asli | C | Rab 10–Kam 11 | ✅ |
| BL-21 | Penjaga sesi (401 → `/masuk`), saldo dari `GET /api/me` | C | Rab 10 | ✅ |
| BL-22 | Unggah ke SAS dengan progres, submit, polling 5 detik; pilihan model + pisah pembicara + hitungan kredit | C | Kam 11–Jum 12 | ✅ (lokal; di Azure lihat BL-30) |
| BL-23 | Halaman kredit: popup Snap bila mode Midtrans, simulasi bila tidak | C | Jum 12 | 🟡 (simulasi ✅) |
| BL-34 | Putuskan: ilustrasi isometrik di halaman aplikasi dikurangi atau dibiarkan | C | — | ⬜ |
| BL-35 | Harga di landing dibaca dari `GET /api/config`, bukan ditulis tetap | C | — | ⬜ (Could) |
| BL-40 | Landing & bagian harga menyebut pilihan model dan pisah pembicara | C | — | ✅ |
| BL-42 | Animasi landing: hero mengetik kalimat bergantian; kartu "Setiap kalimat punya waktunya" memutar gelombang audio dan menulis transkrip mengikuti waktunya. Hanya jalan saat terlihat | C | — | ✅ (desktop + mobile dicek; tampilan `prefers-reduced-motion` belum dicek di perangkat) |

## 8. Infra Azure

| ID | Item | Peran | Hari | Status |
|---|---|---|---|---|
| BL-24 | Cek kuota vCPU Container Apps: 10 vCPU per region (`eastasia`), worker diturunkan ke maks. 4 | A | Rab 10 | ✅ |
| BL-25 | `infra/provision.sh`: resource group, Storage (container, antrean, tabel, lifecycle 7 hari), ACR, Container Apps env (`WorkloadProfiles`) + Log Analytics | A | Rab 10 | ✅ |
| BL-26 | `infra/deploy.sh`: build & push image dengan Docker lokal (ACR Tasks ditolak langganan); `api` (HTTP, max 2, secret, `COOKIE_SECURE=true`); `worker` sebagai Container Apps Job + KEDA `azure-queue` (maks. 4, `WORKER_MODE=once`, timeout 90 menit) | A | Sab 13 | ✅ |
| BL-41 | Akun demo + 2 rekaman contoh di storage Azure lewat `SEED_DEMO=1` | A | Sab 13 | ✅ |
| BL-27 | Budget alert di Cost Management (mis. US$20/bulan, kirim ke email tim) | A | Min 14 | ⬜ |
| BL-44 | API sekarang min 1 replika (diset manual dengan `az containerapp update --min-replicas 1`) supaya demo tidak kena cold start. Setelah presentasi kembalikan ke 0: `az containerapp update -n tf-api -g rg-transcribeflow --min-replicas 0`. `deploy.sh` saat membuat ulang memakai `API_MIN_REPLICAS` (bawaan 0) | A | Min 14 | ⬜ |
| BL-45 | Pindahkan Container Apps kembali ke `indonesiacentral` kalau region itu sudah menerima environment `WorkloadProfiles` lagi (sekarang `ManagedEnvironmentCapacityError`) | A | — | ⬜ (Could) |
| BL-46 | Bersihkan setelah tubes dinilai: `bash infra/destroy.sh` (hapus seluruh resource group) | A | — | ⬜ |

Catatan:
- Image worker dengan `base small medium` ±2 GB. Kalau tarikan image terlalu lambat, build dengan `--build-arg WHISPER_MODELS="base small"` dan sembunyikan pilihan Akurat.
- Deploy butuh Docker Desktop menyala dan jam Windows tersinkron (Azure Storage menolak permintaan kalau jam meleset >15 menit).

## 9. Uji & bahan laporan

| ID | Item | Peran | Hari | Status |
|---|---|---|---|---|
| BL-28 | Ukur RTF tiap model termasuk Akurat di Azure (kolom `rtf` di tabel `jobs`), finalkan tarif & paket di PRD/ARCHITECTURE/BUSINESS dan web. Rekap: `scripts/rtf_report.py` | A, C | Kam 11 | 🟡 (baru Cepat dan Standar + pisah, masing-masing 1 rekaman) |
| BL-29 | `scripts/grant_credits.py` dan `scripts/loadtest.py` | A | Sab 13 | 🟡 (loadtest belum dijalankan ke Azure) |
| BL-30 | Uji alur penuh di Azure lewat UI: masuk akun demo, unggah, polling, unduh `.srt`, hapus; lalu bayar sandbox setelah BL-16 | C | Sab 13 | 🟡 (antrean → KEDA → worker → hasil sudah jalan) |
| BL-31 | 3 rekaman uji (kuliah ID, berisik, EN) + transkrip manual → hitung WER | C | Sab 13–Min 14 | ⬜ |
| BL-32 | Grafik elastisitas (antrean vs eksekusi worker) dari uji beban + screenshot Portal | A, C | Min 14 | ⬜ |
| BL-33 | Perbarui BUSINESS.md dengan biaya per menit dan RTF nyata, termasuk tarif per model dan biaya tetap (ACR Basic, API min 1 replika) | C | Min 14 | ⬜ |
| BL-47 | CI GitHub Actions: `pytest` dengan Azurite + `tsc` + `vite build` di setiap PR (repo belum punya CI) | B | — | ⬜ (Could) |

## Kalau waktu mepet

Dikorbankan duluan (PRD §11): notifikasi Midtrans (BL-19) → Midtrans diganti mode simulasi yang sudah ada → pilihan Akurat (image lebih kecil).

**Tidak boleh dikorbankan:** `api` dan `worker` terpisah, antrean, autoscaling KEDA, login, potong kredit berbasis durasi.
