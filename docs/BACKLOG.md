# Backlog — TranscribeFlow

> Per **10 Des 2026**. Sumber: [PRD §6 & §11](PRD.md#6-fitur), [ARCHITECTURE](ARCHITECTURE.md). Centang item saat selesai, tulis hash commit/PR di sebelahnya.
>
> Peran mengikuti PRD §11: **A** = infra Azure + worker, **B** = api, **C** = web + uji & laporan. Kolom *Hari* = target dari jadwal PRD.

## Sudah selesai

- [x] Dokumen: PRD, userflow, arsitektur, analisis bisnis (BEP), panduan desain
- [x] `scripts/business_model.py` (hitung biaya, BEP, laba)
- [x] Web React + TypeScript di `web/`: landing, masuk, daftar, dasbor, unggah, detail job, kredit. **Masih pakai data contoh** di `web/src/lib/api.ts` (localStorage)

## Urutan kerja

```
BL-01..03 fondasi ──┬─▶ BL-04..06 akun & kredit ──▶ BL-07..10 job api ──┐
                    └─▶ BL-11..15 worker (lokal) ────────────────────────┼─▶ BL-24..27 Azure ──▶ BL-28..33 uji & laporan
BL-16..19 Midtrans (setelah BL-05) ──────────────────────────────────────┤
BL-20..23 sambungkan web (setelah endpoint terkait ada) ─────────────────┘
```

## 1. Fondasi repo & lingkungan lokal

| ID | Item | Peran | Hari | Prioritas |
|---|---|---|---|---|
| BL-01 | `shared/`: status job, kode error, aturan kredit (`ceil(detik/60)`, min 1), path Blob, akses Table Storage | B | Rab 10 | Must |
| BL-02 | `docker-compose.yml`: `api` + `worker` + Azurite; `.env.example`; `.env` masuk `.gitignore` | B | Rab 10 | Must |
| BL-03 | Kerangka `api/` (FastAPI): `GET /healthz`, sajikan `web/dist`, Dockerfile *multi-stage* (Node untuk build web, Python untuk jalan) | B | Rab 10 | Must |

## 2. Akun & kredit (api)

| ID | Item | Peran | Hari | Prioritas |
|---|---|---|---|---|
| BL-04 | `POST /api/auth/register`, `login`, `logout`, `GET /api/me`: bcrypt, JWT di cookie `HttpOnly`+`Secure`+`SameSite=Lax`; daftar memberi 15 kredit | B | Rab 10 | Must (F1) |
| BL-05 | Logika saldo: debit/refund/top-up idempoten dengan ID transaksi tetap (`debit-{job}`, `refund-{job}`), saldo tidak pernah minus (ARCH §5.4) | B | Kam 11 | Must (F9) |
| BL-06 | `GET /api/credits/packages`, `GET /api/credits/transactions` | B | Kam 11 | Must (F3, F12) |

## 3. Job (api)

| ID | Item | Peran | Hari | Prioritas |
|---|---|---|---|---|
| BL-07 | `POST /api/jobs`: cek format, ukuran ≤ 500 MB, saldo ≥ perkiraan → job `awaiting_upload` + URL SAS tulis-saja 1 jam | B | Kam 11 | Must (F4, F6) |
| BL-08 | `POST /api/jobs/{id}/submit`: pastikan blob ada → `queued` → kirim pesan ke `transcribe-jobs` | B | Kam 11 | Must |
| BL-09 | `GET /api/jobs`, `GET /api/jobs/{id}`, `GET /api/jobs/{id}/transcript`; job milik orang lain → 404 | B | Kam 11–Jum 12 | Must (F7, F10) |
| BL-10 | `GET /api/jobs/{id}/download?format=txt\|srt\|vtt` dibentuk dari `segments.json` | B | Jum 12 | Must (F11), `.vtt` Should (F13) |
| BL-10b | `DELETE /api/jobs/{id}` (hanya jika tidak sedang diproses) | B | Min 14 | Should (F15) |

## 4. Worker

| ID | Item | Peran | Hari | Prioritas |
|---|---|---|---|---|
| BL-11 | Ambil pesan (sembunyikan 90 menit), cek status dulu supaya pesan ganda aman, status → `processing` | A | Kam 11 | Must |
| BL-12 | `ffprobe`: ada audio? ≤ 60 menit? Gagal → `failed` tanpa potong kredit | A | Kam 11 | Must (F14) |
| BL-13 | Potong kredit sebelum transkripsi; saldo kurang → `INSUFFICIENT_CREDIT` | A | Jum 12 | Must (F9) |
| BL-14 | `ffmpeg` → WAV mono 16 kHz → faster-whisper `small` int8 (bahasa sesuai job) → `results/{id}/segments.json` → `completed` | A | Kam 11 | Must |
| BL-15 | `dequeue_count` > 3 → `PROCESSING_FAILED` + refund otomatis; Dockerfile worker dengan model di-*bake* | A | Jum 12 | Must |

## 5. Pembayaran Midtrans (sandbox)

| ID | Item | Peran | Hari | Prioritas |
|---|---|---|---|---|
| BL-16 | Daftar akun Midtrans sandbox, simpan Server/Client Key sebagai secret (jangan di repo) | C | Rab 10 | Must |
| BL-17 | `POST /api/credits/orders` → `snap_token`; VA hanya untuk Reguler/Pro | B | Jum 12 | Must (F12) |
| BL-18 | `GET /api/credits/orders/{id}`: cek Status API, top-up sekali saja, cocokkan jumlah bayar | B | Jum 12 | Must |
| BL-19 | `POST /api/payments/midtrans/notify` dengan verifikasi `signature_key`; pasang URL notifikasi di dasbor Midtrans setelah deploy | B | Jum 12, Sab 13 | Should (bisa dikorbankan) |

## 6. Sambungkan web ke api

| ID | Item | Peran | Hari | Prioritas |
|---|---|---|---|---|
| BL-20 | Ganti isi `web/src/lib/api.ts` dengan `fetch` ke endpoint asli; tanda tangan fungsi sudah sama, halaman tidak perlu diubah | C | Rab 10–Kam 11 | Must |
| BL-21 | Penjaga sesi: 401 → arahkan ke `/masuk`; header dan saldo dari `GET /api/me` | C | Rab 10 | Must (F1, F3) |
| BL-22 | Unggah ke URL SAS dengan progres (XHR), lalu `submit`; detail job polling tiap 5 detik | C | Kam 11–Jum 12 | Must (F4, F7, F8) |
| BL-23 | Halaman kredit: muat `snap.js` sandbox, buka popup Snap, lalu cek `GET /api/credits/orders/{id}` | C | Jum 12 | Must (F12) |

## 7. Infra Azure

| ID | Item | Peran | Hari | Prioritas |
|---|---|---|---|---|
| BL-24 | Cek kuota vCPU Container Apps di Azure for Students (butuh 5 × 2 vCPU untuk worker) | A | Rab 10 | Must |
| BL-25 | `infra/provision.sh`: resource group, Storage (container, antrean `transcribe-jobs`, tabel, *lifecycle* hapus berkas asli 7 hari), ACR, Container Apps env + Log Analytics | A | Rab 10 | Must |
| BL-26 | `infra/deploy.sh`: build & push image; `api` (HTTP, min 0/max 2, secret); `worker` sebagai Container Apps Job + KEDA `azure-queue` (maks. 5, cek 10 detik, timeout 90 menit) | A | Sab 13 | Must (F16) |
| BL-27 | Budget alert di Cost Management | A | Min 14 | Should |

## 8. Uji & bahan laporan

| ID | Item | Peran | Hari | Prioritas |
|---|---|---|---|---|
| BL-28 | Ukur RTF nyata di worker, lalu finalkan harga paket di PRD/ARCHITECTURE/BUSINESS dan di web | A, C | Kam 11 | Must |
| BL-29 | `scripts/grant_credits.py` dan `scripts/loadtest.py` (20 job sekaligus) | A | Sab 13 | Must |
| BL-30 | Uji alur penuh di Azure, termasuk bayar sandbox | C | Sab 13 | Must |
| BL-31 | 3 rekaman uji (kuliah ID, berisik, EN) + transkrip manual → hitung WER | C | Sab 13–Min 14 | Must |
| BL-32 | Grafik elastisitas (antrean vs eksekusi worker) dari uji beban + screenshot | A, C | Min 14 | Must |
| BL-33 | Perbarui BUSINESS.md dengan biaya per menit dan RTF nyata | C | Min 14 | Must |

## 9. Tampilan (opsional)

| ID | Item | Peran | Prioritas |
|---|---|---|---|
| BL-34 | Putuskan: ilustrasi isometrik di halaman aplikasi (dasbor, unggah, kredit, masuk/daftar) dikurangi atau dibiarkan | C | Could |
| BL-35 | Harga di landing dan halaman kredit dibaca dari `GET /api/credits/packages`, bukan ditulis tetap | C | Could |

## Kalau waktu mepet

Dikorbankan duluan (PRD §11): BL-10b hapus job → `.vtt` → tampilan transkrip (cukup unduh) → riwayat transaksi → BL-19 notifikasi Midtrans → Midtrans diganti tombol beli simulasi.

**Tidak boleh dikorbankan:** `api` dan `worker` terpisah, antrean, autoscaling KEDA, login, potong kredit berbasis durasi.
