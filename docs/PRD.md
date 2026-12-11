# PRD — TranscribeFlow

> Product Requirements Document
> Proyek: TranscribeFlow: AI Audio & Video Transcription as a Service
> Mata kuliah: ET3204 Layanan Tersambung dan Komputasi Awan
> Tim: Adhimas Aryo Bimo (13523052), Muhammad Ghifary Komara Putra (13523066), Muhammad Adha Ridwan (13523098)
> Status: **Draf v0.5** (10 Des 2026; tambah pilihan model dan pisah pembicara). Versi sederhana untuk tugas besar, dengan login, sistem kredit, dan pembayaran Midtrans (sandbox).
> Dokumen terkait: [USERFLOW.md](USERFLOW.md), [ARCHITECTURE.md](ARCHITECTURE.md), [BUSINESS.md](BUSINESS.md) (biaya, BEP, laba), `ref/docs/` (Progress Report 1 & deck proposal)

Tanda **[usulan]** menandai keputusan yang belum dikonfirmasi tim.

---

## 1. Ringkasan

TranscribeFlow adalah layanan web berbayar-per-menit untuk mengubah rekaman audio/video menjadi **transkrip teks dan subtitle** secara otomatis. Pengguna mendaftar, mendapat kredit gratis, mengunggah berkas, lalu sistem memprosesnya di latar belakang dengan model Speech-to-Text yang sudah tersedia (faster-whisper). Setiap menit audio memakai 1 kredit. Kredit bisa ditambah dengan membeli paket.

Layanan di-deploy di **Microsoft Azure** dengan dua service terpisah (`api` dan `worker`) yang dihubungkan antrean. Jumlah worker naik-turun otomatis mengikuti jumlah job di antrean.

## 2. Masalah (ringkasan PR1)

- Banyak informasi penting ada dalam bentuk rekaman (kuliah, rapat, webinar) dan sulit dicari.
- Transkripsi manual lambat dan mahal (Rev: US$1,99/menit, ±16 jam untuk rekaman 31–60 menit).
- Model ASR terbuka sudah bagus, tapi memakainya butuh kemampuan teknis.
- Kebutuhan transkripsi naik-turun, sehingga kapasitas perlu menyesuaikan beban.

## 3. Pengguna sasaran

Mahasiswa dan dosen yang ingin transkrip rekaman kuliah/rapat, serta kreator yang butuh subtitle `.srt`. Untuk tubes, pengujinya adalah tim sendiri dan dosen/asisten saat demo.

## 4. Tujuan

| # | Tujuan | Ukuran keberhasilan |
|---|---|---|
| G1 | Unggahan berubah jadi transkrip otomatis | Rekaman 10 menit diproses tanpa intervensi manual, hasil bisa diunduh |
| G2 | Memakai STT yang sudah tersedia | faster-whisper (model Whisper terbuka), tanpa pelatihan model |
| G3 | Kapasitas mengikuti permintaan | Demo: 20 job sekaligus → worker naik otomatis sampai 5 → kembali ke 0 saat antrean kosong |
| G4 | Berguna untuk kebutuhan nyata | `.txt` dan `.srt` bisa langsung dipakai (subtitle tampil benar di VLC/YouTube) |
| G5 | Punya model bisnis yang masuk akal | Pemakaian dihitung per menit audio (kredit), saldo selalu benar, harga paket bisa dibandingkan dengan biaya Azure dan tarif Rev |

### Di luar cakupan tubes

Pembayaran produksi (tubes memakai Midtrans mode sandbox), login Google/Microsoft, reset kata sandi, verifikasi email, deteksi bahasa otomatis, bahasa selain Indonesia & Inggris, editor transkrip, diarisasi pembicara, terjemahan, transkripsi real-time, panel admin, aplikasi mobile. Semuanya bisa disebut sebagai pengembangan lanjutan di laporan.

### Dianggap gagal walau "jalan"

- Pengguna tidak tahu apakah berkasnya sedang diproses, macet, atau gagal.
- Kredit terpotong padahal hasilnya tidak didapat, atau terpotong dua kali.
- Saldo bisa minus.
- Satu job bermasalah membuat antrean macet.
- Worker menyala terus walau tidak ada job (kredit Azure habis).
- "Modular" hanya di diagram: `api` dan `worker` harus benar-benar dua service terpisah di Azure.

## 5. Halaman

| Kode | Halaman | Akses |
|---|---|---|
| P1 | **Landing page**: penjelasan layanan, cara kerja, harga paket, tombol daftar | Publik |
| P2 | **Masuk** | Publik |
| P3 | **Daftar** | Publik |
| P4 | **Dasbor**: saldo kredit + daftar job | Login |
| P5 | **Unggah**: pilih berkas & bahasa, perkiraan biaya, progres | Login |
| P6 | **Detail job**: status langsung, transkrip, unduh | Login |
| P7 | **Kredit**: saldo, beli paket, riwayat transaksi | Login |

Detail alur dan sketsa tiap halaman ada di [USERFLOW.md](USERFLOW.md).

## 6. Fitur

| ID | Fitur | Prioritas |
|---|---|---|
| F1 | Daftar, masuk, keluar (email + kata sandi) | Must |
| F2 | Landing page: hero, cara kerja 3 langkah, tabel harga, ajakan daftar | Must |
| F3 | Saldo kredit tampil di dasbor & header | Must |
| F4 | Unggah audio/video (drag & drop) dengan bilah progres | Must |
| F5 | Pilih bahasa rekaman: **Indonesia** (default) atau **Inggris** | Must |
| F6 | Perkiraan biaya kredit sebelum mulai; tolak jika saldo jelas kurang | Must |
| F7 | Status job diperbarui otomatis (antre → diproses → selesai/gagal) | Must |
| F8 | Pengguna boleh menutup halaman dan kembali nanti | Must |
| F9 | Kredit dipotong berdasarkan durasi asli; dikembalikan jika gagal karena sistem | Must |
| F10 | Lihat transkrip di web dengan penanda waktu | Must |
| F11 | Unduh `.txt` dan `.srt` | Must |
| F12 | Halaman kredit: beli paket lewat Midtrans Snap (sandbox) + riwayat transaksi | Must |
| F13 | Unduh `.vtt` | Should |
| F14 | Pesan jelas saat berkas ditolak, kredit kurang, atau proses gagal | Must |
| F15 | Hapus job beserta berkasnya | Should |
| F16 | Worker di-scale otomatis berdasarkan antrean (0–5) | Must |
| F17 | Pilih model transkripsi: **Cepat**, **Standar** (bawaan), **Akurat**, dengan tarif kredit berbeda | Should |
| F18 | **Pisahkan pembicara**: tiap kalimat diberi label Pembicara 1, 2, … (jumlah otomatis atau dipilih 2–6) | Should |

## 7. Aturan

### 7.1 Berkas
- **Format diterima:** audio `mp3, wav, m4a, aac, ogg, flac`; video `mp4, mov, mkv, webm`.
- **Batas:** ukuran ≤ **500 MB** (dikonfirmasi tim); durasi ≤ **60 menit** **[usulan]**, karena worker berjalan di CPU.
- **Penyimpanan:** berkas asli otomatis dihapus setelah 7 hari **[usulan]**; hasil transkrip disimpan sampai job dihapus.
- **Coba ulang:** job yang gagal karena kesalahan sistem dicoba ulang maks. 3 kali.

### 7.2 Kredit

| Aturan | Nilai |
|---|---|
| Satuan | **1 kredit = 1 menit audio dengan model Standar**, dibulatkan ke atas per job, minimal 1 (12:30 → 13 kredit). Model lain dan pisah pembicara memakai tarif di §7.4 |
| Dasar hitung | Durasi asli yang diukur server, bukan angka dari browser |
| Bonus daftar | **15 kredit** (dikonfirmasi tim), turun dari 30 karena hitungan BEP ([BUSINESS §6](BUSINESS.md#6-break-even-point-bep)) |
| Dipotong kapan | Setelah berkas dipastikan valid, sebelum transkripsi |
| Berkas bermasalah (rusak, tanpa audio, > 60 menit) | Tidak dipotong |
| Gagal karena sistem | Dikembalikan penuh otomatis |
| Saldo kurang | Ditolak; tidak ada yang dipotong |

Kenapa per menit, bukan per berkas atau per MB: biaya komputasi sebanding dengan panjang audio. Video 500 MB bisa saja hanya 5 menit audio. Tarif per menit juga dipakai layanan komersial (Rev), sehingga mudah dibandingkan.

### 7.3 Paket **[final, RTF diukur 11 Des 2026]**

| Paket | Kredit | Harga |
|---|---|---|
| Gratis (saat daftar) | 15 | Rp0 |
| Hemat | 60 | Rp10.000 |
| Reguler | 300 | Rp40.000 |
| Pro | 1.000 | Rp120.000 |

Pembelian memakai **Midtrans Snap mode sandbox** (QRIS, GoPay, VA; tanpa uang sungguhan). Paket Hemat hanya QRIS/e-wallet karena biaya VA flat Rp4.000. Detail di [ARCHITECTURE §4.13](ARCHITECTURE.md#413-pembayaran-midtrans-snap-mode-sandbox).

Dengan harga ini dan RTF terukur, biaya Azure ±Rp22 per kredit, margin per paket 80–82%, dan **BEP ±15 pelanggan bayar per bulan**. Perhitungan lengkap di [BUSINESS.md](BUSINESS.md).

### 7.4 Tarif per model

Biaya satu rekaman = `ceil(menit × tarif)`, minimal 1. Tarif diatur di `shared/pricing.py` atau env `TF_RATES` tanpa mengubah kode.

| Pilihan | Model faster-whisper | Tarif | 12:30 menjadi |
|---|---|---|---|
| Cepat | `base` | 0,5 kredit/menit | 7 kredit |
| Standar (bawaan) | `small` | 1 kredit/menit | 13 kredit |
| Akurat | `medium` | 2 kredit/menit | 25 kredit |
| + Pisahkan pembicara | sherpa-onnx (pyannote 3.0 + 3D-Speaker) | +0,5 kredit/menit | Standar: 19 kredit |

Tarif mengikuti beban komputasi. RTF terukur di Azure (2 vCPU): Cepat 0,04, Standar 0,17, Akurat 0,46; pisah pembicara menambah ±0,15–0,25. Biaya per kredit Rp7–24 di semua pilihan, jadi tarif ini **final** ([BUSINESS §3.1](BUSINESS.md#31-biaya-komputasi-per-pilihan-model-terukur)).

Label pembicara berupa nomor urut kemunculan, bukan nama orang. Ucapan yang tumpang tindih atau suara yang sangat mirip bisa salah label; ini dicatat sebagai batasan di laporan.

## 8. Kebutuhan non-fungsional

| Aspek | Kebutuhan |
|---|---|
| Skalabilitas | Worker scale 0–5 berdasarkan panjang antrean (KEDA); `api` dan `worker` di-scale terpisah |
| Responsivitas | Halaman & API (selain unggah) terasa instan (< 0,5 detik) |
| Keandalan | Worker *crash* → job diproses ulang otomatis; satu job gagal tidak menghentikan yang lain |
| Konsistensi kredit | Saldo tidak pernah minus, tidak ada potongan ganda, riwayat transaksi selalu cocok dengan saldo |
| Biaya | Muat di kredit Azure for Students; target ~US$5–10/bulan |
| Keamanan | HTTPS, kata sandi di-hash, sesi di cookie `HttpOnly`, storage privat, unggah lewat URL SAS sementara, tidak ada kunci di repo |
| Tampilan | Rapi dan konsisten mengikuti [DESIGN.md](DESIGN.md), nyaman di laptop dan ponsel, bisa dipakai dengan keyboard |
| Reproducibility | Resource Azure dibuat & di-deploy lewat skrip Azure CLI, bukan klik manual |

## 9. Batasan

- **Azure for Students** milik Adhimas: kredit terbatas, kemungkinan tanpa GPU, jadi ASR berjalan di CPU.
- **Tenggat: MVP berjalan di Azure sebelum 15 Desember 2026** (±5 hari dari 10 Des).
- Tim 3 orang.

## 10. Ukuran keberhasilan untuk laporan

1. **Akurasi:** WER pada 3 rekaman uji (kuliah Bahasa Indonesia, rekaman berisik, rekaman Bahasa Inggris) dibanding transkrip manual.
2. **Kecepatan:** *real-time factor* = waktu proses ÷ durasi rekaman.
3. **Elastisitas:** grafik jumlah pesan antrean vs jumlah eksekusi worker saat uji 20 job.
4. **Biaya & bisnis:** biaya Azure per menit audio (Cost Management) vs harga per kredit vs tarif Rev (US$1,99/menit); BEP dan laba dihitung ulang dengan RTF nyata ([BUSINESS.md](BUSINESS.md)).

**Hasil (11 Des 2026):**

| Ukuran | Hasil | Data |
|---|---|---|
| WER (rekaman TTS; batas bawah) | Kuliah ID: Cepat 9,3% · Standar 3,1% · Akurat 1,6%. Kuliah ID berisik (SNR ±5 dB): 22,5% · 6,2% · 3,1%. Rapat EN: 0% · 0% · 1,0% | [wer-2026-12-11.md](data/wer-2026-12-11.md), `scripts/wer.py` |
| RTF di Azure | Cepat 0,04 · Standar 0,17 · Akurat 0,46; + pisah pembicara 0,24 · 0,32 · 0,72 | [rtf-2026-12-11.md](data/rtf-2026-12-11.md) |
| Elastisitas | lihat ARCHITECTURE §12 | `scripts/elasticity.py` |
| Biaya & BEP | ±Rp22 per kredit, margin 80–82%, BEP 15 pembeli/bulan | [BUSINESS.md](BUSINESS.md) |

## 11. Jadwal **[usulan]**

Peran: **A** = infra Azure + worker, **B** = api (auth, kredit, job), **C** = situs web + uji & bahan laporan. Siapa mengisi A/B/C diputuskan tim.

| Tanggal | A (infra + worker) | B (api) | C (web + uji) | Target akhir hari |
|---|---|---|---|---|
| Rab 10 Des | Cek kuota vCPU; buat resource group, Storage Account, ACR, Container Apps env via `provision.sh` | Scaffold repo, `shared/`, docker-compose + Azurite; daftar/masuk/keluar | Halaman React di `web/` sudah ada (data contoh); sambungkan daftar/masuk ke api; **daftar akun Midtrans sandbox** | Resource Azure ada, bisa daftar & masuk di lokal |
| Kam 11 Des | Worker: ffprobe + ffmpeg + faster-whisper, jalan di lokal; **ukur RTF** | Logika kredit (saldo, potong, kembalikan, top-up) + `POST /jobs` (SAS), `submit`, `GET /jobs` | Dasbor + halaman unggah (progres, perkiraan biaya) | Satu berkas diproses end-to-end di lokal, kredit terpotong; **harga paket difinalkan dari RTF** |
| Jum 12 Des | Worker memotong/mengembalikan kredit; Dockerfile (model di-bake), push ke ACR | `transcript`, `download` (txt/srt/vtt), kode error; **Midtrans: buat order, cek status, notifikasi** | Halaman detail (polling, transkrip, unduh) + halaman kredit dengan popup Snap | Alur penuh (termasuk beli kredit sandbox) lewat UI di lokal |
| Sab 13 Des | Deploy worker sebagai Container Apps Job + aturan KEDA | Deploy `api` ke Container Apps, secret, lifecycle Blob; **pasang URL notifikasi di dasbor Midtrans** | Uji alur di Azure (termasuk bayar sandbox), siapkan 3 rekaman uji + transkrip manual | Alur penuh jalan di Azure |
| Min 14 Des | Uji beban 20 job, ambil grafik, budget alert | Perbaikan bug, `DELETE` | Ukur WER, perbarui angka di BUSINESS.md dengan RTF nyata, tangkapan layar, bahan laporan | **Demo siap** |

Jika waktu mepet, yang dikorbankan duluan: F15 (hapus) → F13 (`.vtt`) → F10 (cukup tombol unduh) → riwayat transaksi di F12 → notifikasi Midtrans (cukup cek status setelah popup ditutup) → Midtrans diganti tombol beli simulasi. Yang **tidak boleh** dikorbankan: `api` dan `worker` terpisah, antrean, autoscaling KEDA, login, dan potong kredit berbasis durasi.

## 12. Risiko

| Risiko | Mitigasi |
|---|---|
| Tidak ada kuota vCPU yang cukup | Cek hari pertama; turunkan maks. worker ke 2–3 |
| Transkripsi CPU lambat | Model `small` int8; kalau masih lambat pakai `base`; batasi durasi 60 menit; pakai rekaman pendek saat demo |
| Notifikasi Midtrans tidak sampai (mis. saat lokal) | Jalur kedua: cek Status API saat popup ditutup ([ARCHITECTURE §4.13](ARCHITECTURE.md#413-pembayaran-midtrans-snap-mode-sandbox)) |
| RTF ternyata ≥ 1 sehingga paket rugi | Ukur 11 Des; naikkan harga, pakai model `base`, atau CPU lebih besar ([BUSINESS §6](BUSINESS.md#6-break-even-point-bep)) |
| Bug saldo kredit (minus / potong ganda) | Semua perubahan saldo lewat satu fungsi di `shared/` dengan transaksi atomik (ARCHITECTURE §5.4) + tes unit untuk kasus bersamaan & pesan ganda |
| Image worker besar (±1 GB dengan model) | Bangun di ACR (`az acr build`), terima *cold start* beberapa detik dan catat di laporan |
| Kredit Azure habis | Semua scale ke 0 saat idle, budget alert US$20 |
| Akurasi Bahasa Indonesia kurang | Pilih bahasa secara eksplisit (bukan deteksi), bandingkan `small` vs `base` pada rekaman uji |
