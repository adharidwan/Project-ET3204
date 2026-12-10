# Userflow — TranscribeFlow

> Status: **Draf v0.4** (10 Des 2026). Versi sederhana untuk tugas besar, dengan login, sistem kredit, dan pembayaran Midtrans (sandbox).
> Dokumen terkait: [PRD.md](PRD.md), [ARCHITECTURE.md](ARCHITECTURE.md)

Isi dokumen ini: apa yang dilihat dan dilakukan pengguna, dari pertama mengenal layanan sampai mengunduh hasil, termasuk urusan kredit dan saat ada yang salah. Diagram memakai Mermaid, yang tampil langsung di GitHub dan VS Code.

---

## 1. Peta halaman

| Kode | Halaman | Akses | Isi |
|---|---|---|---|
| P1 | **Landing** | Publik | Hero, cara kerja 3 langkah, tabel harga, tombol "Coba gratis" |
| P2 | **Masuk** | Publik | Email + kata sandi |
| P3 | **Daftar** | Publik | Nama, email, kata sandi; info "dapat 15 kredit gratis" |
| P4 | **Dasbor** | Login | Kartu saldo kredit + daftar job + tombol "Transkripsi baru" |
| P5 | **Unggah** | Login | Drag & drop, bahasa, perkiraan biaya, tombol "Mulai", progres |
| P6 | **Detail Job** | Login | Status langsung; setelah selesai: transkrip + unduh |
| P7 | **Kredit** | Login | Saldo, paket untuk dibeli, riwayat transaksi |

Semua halaman login punya header yang sama: logo, **saldo kredit**, tautan Dasbor / Kredit, tombol Keluar.

```mermaid
flowchart LR
    P1[P1 Landing] -->|Coba gratis| P3[P3 Daftar]
    P1 -->|Masuk| P2[P2 Masuk]
    P3 -->|berhasil, +15 kredit| P4[P4 Dasbor]
    P2 -->|berhasil| P4
    P4 -->|Transkripsi baru| P5[P5 Unggah]
    P5 -->|Mulai| P6[P6 Detail Job]
    P4 -->|klik job| P6
    P4 -->|saldo / Beli kredit| P7[P7 Kredit]
    P5 -->|kredit kurang → Beli kredit| P7
    P7 -->|kembali| P4
    P6 -->|kembali| P4
```

## 2. Alur pengguna baru (daftar sampai transkrip pertama)

```mermaid
flowchart TD
    A([Buka TranscribeFlow]) --> B[P1: Landing]
    B --> C[Klik 'Coba gratis']
    C --> D[P3: isi nama, email, kata sandi]
    D --> E{Email sudah terdaftar?}
    E -- ya --> E1[Pesan: email sudah dipakai, silakan masuk] --> D
    E -- tidak --> F[Akun dibuat, saldo 15 kredit, langsung masuk]
    F --> G[P4: Dasbor, belum ada job]
    G --> H[Klik 'Transkripsi baru']
    H --> I[P5: pilih berkas]
    I --> J{Format & ukuran valid?}
    J -- tidak --> J1[Pesan: format/ukuran tidak didukung] --> I
    J -- ya --> K[Tampil perkiraan: '±13 kredit · saldo 15']
    K --> L[Pilih bahasa, klik 'Mulai']
    L --> M{Saldo cukup?}
    M -- tidak --> M1[Pesan kredit kurang + tombol 'Beli kredit'] --> P7[P7: Kredit]
    M -- ya --> N[Berkas terunggah, progres 0–100%]
    N --> O[P6: 'Dalam antrean' → 'Sedang diproses']
    O --> Q{Hasil}
    Q -- selesai --> R[Transkrip tampil + unduh .txt / .srt<br/>saldo 15 → 2]
    Q -- gagal --> S[Pesan gagal + alasan<br/>+ info kredit tidak dipotong / dikembalikan]
```

### Langkah demi langkah

| # | Pengguna | Sistem | Halaman |
|---|---|---|---|
| 1 | Membuka web | Menampilkan landing page dan tabel harga | P1 |
| 2 | Klik **Coba gratis**, isi formulir | Membuat akun, memberi 15 kredit, langsung masuk | P3 → P4 |
| 3 | Klik **Transkripsi baru** | Menampilkan halaman unggah | P5 |
| 4 | Menyeret `kuliah.m4a` (12:30) | Cek format & ukuran, membaca durasi → "Perkiraan biaya: 13 kredit · Saldo: 15" | P5 |
| 5 | Pilih **Indonesia**, klik **Mulai** | Cek saldo, membuat job, mengunggah berkas dengan bilah progres | P5 |
| 6 | (menunggu unggahan) | Job masuk antrean, pindah ke halaman detail | P6 |
| 7 | Boleh menutup tab | Proses tetap berjalan di cloud; kredit dipotong saat worker mulai | — |
| 8 | Kembali nanti, masuk lagi | Dasbor: saldo 2, job berstatus **Selesai** | P4 |
| 9 | Klik job, lalu **Unduh .srt** | Transkrip tampil; berkas subtitle terunduh | P6 |

Jika browser tidak bisa membaca durasi (mis. beberapa `.mkv`), P5 menampilkan "Biaya dihitung setelah berkas diperiksa (1 kredit/menit)". Server tetap memotong berdasarkan durasi asli.

## 3. Alur beli kredit (Midtrans Snap, sandbox)

```mermaid
flowchart TD
    A[P4 Dasbor / pesan kredit kurang] --> B[P7: Kredit]
    B --> C[Lihat saldo + 3 paket]
    C --> D[Klik 'Beli' pada paket Reguler]
    D --> E[Popup Midtrans: pilih QRIS / GoPay / VA]
    E -- tutup popup --> C
    E --> F[Bayar di simulator sandbox]
    F --> G{Hasil pembayaran}
    G -- berhasil --> H[P7: 'Pembayaran berhasil' · saldo +300]
    G -- menunggu, mis. VA belum dibayar --> I[P7: 'Menunggu pembayaran'<br/>saldo bertambah otomatis setelah dibayar]
    G -- kedaluwarsa / gagal --> J[P7: 'Pembayaran tidak berhasil', saldo tetap]
    H --> K[Riwayat transaksi diperbarui]
```

| # | Pengguna | Sistem |
|---|---|---|
| 1 | Klik **Beli** pada paket | Membuat order, membuka popup pembayaran Midtrans |
| 2 | Memilih metode & membayar | Midtrans memproses (di sandbox lewat simulator, tanpa uang sungguhan) |
| 3 | Popup tertutup | Halaman mengecek status order; jika lunas, saldo bertambah dan pesan sukses tampil |
| 4 | (jika bayar belakangan, mis. VA) | Notifikasi Midtrans menambah saldo otomatis saat dibayar; pengguna melihatnya saat membuka halaman lagi |

Paket Hemat hanya menampilkan QRIS dan e-wallet; Virtual Account muncul untuk Reguler & Pro ([BUSINESS §9](BUSINESS.md#9-rekomendasi-untuk-keputusan)).

## 4. Status job di layar

| Status sistem | Label | Tanda | Kredit |
|---|---|---|---|
| `awaiting_upload` | Mengunggah… | bilah progres % | belum dipotong |
| `queued` | Dalam antrean | ikon jam | belum dipotong |
| `processing` | Sedang diproses | spinner + "durasi 12:30 · 13 kredit" | dipotong di awal tahap ini |
| `completed` | Selesai | centang hijau | "13 kredit terpakai" |
| `failed` | Gagal | tanda seru merah + alasan | "tidak dipotong" / "dikembalikan" |

Halaman detail menanyakan status ke server tiap ±5 detik dan berhenti saat `completed` atau `failed`. Diagram transisi status ada di [ARCHITECTURE §7.2](ARCHITECTURE.md#72-status-job).

## 5. Saat ada yang salah

| Kasus | Ketahuan di | Pesan ke pengguna | Kredit | Jalan keluar |
|---|---|---|---|---|
| Email sudah terdaftar | Daftar | "Email sudah dipakai. Silakan masuk." | — | Masuk |
| Email/kata sandi salah | Masuk | "Email atau kata sandi salah." | — | Coba lagi |
| Sesi habis (7 hari) | Halaman login | Diarahkan ke P2, lalu kembali ke halaman semula | — | Masuk lagi |
| Format tidak didukung | Browser | "Format .docx tidak didukung. Gunakan mp3, wav, m4a, mp4, …" | — | Pilih berkas lain |
| Berkas > 500 MB | Browser | "Ukuran maksimal 500 MB (berkas ini 812 MB)" | — | Kompres/potong |
| Saldo jelas kurang | Saat klik Mulai | "Butuh ±58 kredit, saldo 15." + **Beli kredit** | tidak dipotong | Beli kredit |
| Saldo ternyata kurang (durasi asli lebih panjang) | Worker | "Kredit tidak cukup (butuh 58, saldo 15)." | tidak dipotong | Beli kredit, unggah ulang |
| Koneksi putus saat unggah | Browser | "Unggahan terputus" + **Coba lagi** | tidak dipotong | Unggah ulang |
| Tab ditutup saat unggah | — | Setelah 1 jam: **Gagal**, "Unggahan tidak selesai" | tidak dipotong | Buat transkripsi baru |
| Berkas rusak / tanpa audio | Worker | "Berkas tidak bisa dibaca" / "Video ini tidak berisi audio" | tidak dipotong | Periksa berkas |
| Durasi > 60 menit | Worker | "Durasi maksimal 60 menit (rekaman ini 1:24:10)" | tidak dipotong | Potong rekaman |
| Rekaman tanpa ucapan | Worker | **Selesai**, catatan "Tidak terdeteksi ucapan" | terpotong | — |
| Pembayaran kedaluwarsa / dibatalkan | Midtrans | "Pembayaran tidak berhasil. Saldo tidak berubah." | — | Beli lagi |
| Kesalahan sistem | Worker | Dicoba ulang diam-diam (maks. 3×); jika tetap gagal: "Transkripsi gagal. Kredit sudah dikembalikan." | dikembalikan | Unggah ulang |

## 6. Sketsa halaman

### P1 — Landing

```
┌──────────────────────────────────────────────────────────────┐
│ TranscribeFlow                         Harga   [Masuk] [Daftar]│
├──────────────────────────────────────────────────────────────┤
│        Ubah rekaman jadi teks & subtitle dalam hitungan menit │
│        Unggah kuliah, rapat, atau webinar. Unduh .txt / .srt. │
│                  [ Coba gratis — 15 menit ]                   │
│                                                              │
│  ① Unggah            ② Kami proses          ③ Unduh           │
│  audio / video       di cloud, otomatis      teks & subtitle  │
│                                                              │
│  Harga — 1 kredit = 1 menit audio                             │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐          │
│  │ Gratis   │ │ Hemat    │ │ Reguler  │ │ Pro      │          │
│  │ 15 kredit│ │ 60 kredit│ │300 kredit│ │1000 kredit│         │
│  │ Rp0      │ │ Rp10rb   │ │ Rp40rb   │ │ Rp120rb  │          │
│  └──────────┘ └──────────┘ └──────────┘ └──────────┘          │
└──────────────────────────────────────────────────────────────┘
```

### P4 — Dasbor

```
┌──────────────────────────────────────────────────────────────┐
│ TranscribeFlow   Dasbor  Kredit        ◎ 2 kredit   [Keluar]  │
├──────────────────────────────────────────────────────────────┤
│ ┌─────────────────────────┐                                   │
│ │ Saldo: 2 kredit         │              [+ Transkripsi baru] │
│ │ ≈ 2 menit audio         │                                   │
│ │ [Beli kredit]           │                                   │
│ └─────────────────────────┘                                   │
│ Berkas            Durasi   Bahasa  Kredit  Status        Tgl  │
│ ─────────────────────────────────────────────────────────────│
│ kuliah.m4a        12:30    ID      13      ✔ Selesai     10/12│
│ rapat.mp4         —        ID      —       ⟳ Dalam antrean 10/12│
│ wawancara.mkv     1:24:10  EN      0       ⚠ Gagal (durasi) 09/12│
└──────────────────────────────────────────────────────────────┘
```

### P5 — Unggah

```
┌──────────────────────────────────────────────────────────────┐
│ TranscribeFlow   Dasbor  Kredit        ◎ 15 kredit  [Keluar]  │
├──────────────────────────────────────────────────────────────┤
│  ┌────────────────────────────────────────────────────────┐  │
│  │     Seret berkas audio/video ke sini                   │  │
│  │     atau [Pilih berkas]                                │  │
│  │     mp3 wav m4a aac ogg flac mp4 mov mkv webm          │  │
│  │     Maks. 500 MB · 60 menit                            │  │
│  └────────────────────────────────────────────────────────┘  │
│  kuliah.m4a · 18 MB · 12:30                             [✕]  │
│                                                              │
│  Bahasa rekaman:  (•) Indonesia  ( ) Inggris                 │
│  Perkiraan biaya: 13 kredit · Saldo: 15 → sisa 2             │
│                                                              │
│  [ Mulai ]                                                   │
│  Mengunggah… ███████████░░░░░░░░░ 54%                        │
└──────────────────────────────────────────────────────────────┘
```

### P6 — Detail Job (selesai)

```
┌──────────────────────────────────────────────────────────────┐
│ ← Dasbor          kuliah.m4a                        [Hapus]  │
├──────────────────────────────────────────────────────────────┤
│  ✔ Diunggah ── ✔ Antre ── ✔ Diproses ── ✔ Selesai             │
│  12:30 · Indonesia · 13 kredit · diproses 7 menit            │
│  Unduh: [.txt] [.srt] [.vtt]                                 │
│ ─────────────────────────────────────────────────────────────│
│  00:00:01  Selamat pagi semuanya, terima kasih sudah hadir…  │
│  00:00:07  Hari ini kita akan membahas komputasi awan…       │
└──────────────────────────────────────────────────────────────┘
```

Saat masih diproses, bagian unduh & transkrip diganti teks: "Anda boleh menutup halaman ini. Hasil akan ada di Dasbor."

### P7 — Kredit

```
┌──────────────────────────────────────────────────────────────┐
│ TranscribeFlow   Dasbor  Kredit        ◎ 2 kredit   [Keluar]  │
├──────────────────────────────────────────────────────────────┤
│  Saldo: 2 kredit (≈ 2 menit audio)                            │
│                                                              │
│  Beli kredit  (bayar via QRIS / e-wallet / VA)               │
│  Hemat 60 · Rp10.000 [Beli]   Reguler 300 · Rp40.000 [Beli]   │
│  Pro 1.000 · Rp120.000 [Beli]                                 │
│                                                              │
│  Riwayat                                                     │
│  Tgl     Keterangan                     Jumlah    Saldo      │
│  10/12   Transkripsi kuliah.m4a         −13       2          │
│  10/12   Bonus pendaftaran              +15       15         │
└──────────────────────────────────────────────────────────────┘
```

## 7. Di balik layar

```mermaid
sequenceDiagram
    actor U as Browser
    participant API as api
    participant T as Table
    participant B as Blob
    participant Q as Queue
    participant W as worker
    participant MT as Midtrans

    U->>API: POST /api/auth/login
    API->>T: cek users (bcrypt)
    API-->>U: cookie sesi
    U->>API: POST /api/jobs (nama, ukuran, bahasa, perkiraan durasi)
    API->>T: cek saldo ≥ perkiraan, simpan job (awaiting_upload)
    API-->>U: job_id + URL unggah (SAS)
    U->>B: unggah berkas langsung
    U->>API: POST /api/jobs/{id}/submit
    API->>T: status queued
    API->>Q: masukkan job_id
    loop tiap ±5 detik
        U->>API: GET /api/jobs/{id}
        API-->>U: status
    end
    Note over Q,W: KEDA melihat pesan → menjalankan worker
    Q->>W: ambil pesan
    W->>T: status processing
    W->>B: unduh berkas, ffprobe (durasi asli)
    W->>T: potong kredit (saldo + transaksi, atomik)
    W->>W: ffmpeg → faster-whisper
    W->>B: simpan segments.json
    W->>T: status completed
    W->>Q: hapus pesan
    U->>API: GET /api/jobs/{id}/download?format=srt
    API->>B: baca segments.json
    API-->>U: berkas .srt

    Note over U,MT: Beli kredit
    U->>API: POST /api/credits/orders (paket)
    API->>T: simpan order (pending)
    API->>MT: buat transaksi Snap
    API-->>U: snap_token
    U->>MT: bayar di popup Snap
    MT->>API: notifikasi (signature_key)
    API->>MT: cek Status API
    API->>T: tambah kredit + order paid (sekali saja)
    U->>API: GET /api/credits/orders/{id}
    API-->>U: status paid, saldo baru
```
