# Arsitektur — TranscribeFlow

> Status: **Draf v0.4** (10 Des 2026). Versi sederhana untuk tugas besar, dengan login, sistem kredit, dan pembayaran Midtrans (sandbox).
> Dokumen terkait: [PRD.md](PRD.md), [USERFLOW.md](USERFLOW.md), [BUSINESS.md](BUSINESS.md)

Tanda **[usulan]** menandai keputusan yang diambil saat menyusun dokumen ini dan belum dikonfirmasi tim.

---

## 1. Ringkasan

TranscribeFlow hanya terdiri dari **2 service** dan **3 resource Azure**:

| | Apa | Di Azure |
|---|---|---|
| Service 1 | **`api`**: situs web (landing, dasbor), login, kredit & pembayaran, membuat job, memberi URL unggah, membentuk berkas hasil | Container App |
| Service 2 | **`worker`**: cek berkas (ffprobe), **memotong kredit**, ekstrak audio (ffmpeg), transkripsi (faster-whisper) | Container Apps Job, dipicu antrean |
| Resource 1 | **Container Apps Environment**: tempat kedua service berjalan | |
| Resource 2 | **Storage Account**: **Blob** (berkas), **Queue** (antrean job), **Table** (pengguna, kredit, job) | |
| Resource 3 | **Container Registry**: menyimpan image Docker | |
| Layanan luar | **Midtrans** (mode *sandbox*): halaman bayar (Snap) dan notifikasi pembayaran | di luar Azure |

Worker tidak menyala terus. **KEDA** (autoscaler bawaan Container Apps) menghitung pesan di antrean dan menjalankan worker sebanyak yang dibutuhkan: 0 pesan berarti 0 worker, 5 pesan berarti 5 worker paralel. Ini wujud konkret *rapid elasticity* dan *measured service* (NIST SP 800-145) yang dikutip di Progress Report 1. *Measured service* juga muncul di sisi bisnis: pengguna membayar sesuai menit audio yang benar-benar diproses (sistem kredit, §5).

## 2. Gambaran arsitektur

```mermaid
flowchart LR
    U[Browser pengguna]

    subgraph Azure["Azure (satu resource group)"]
        subgraph CAE["Container Apps Environment"]
            API["api<br/>(Container App)<br/>FastAPI + situs web<br/>login, kredit, job"]
            W["worker<br/>(Container Apps Job)<br/>ffprobe, ffmpeg,<br/>faster-whisper"]
        end

        subgraph SA["Storage Account"]
            BLOB[(Blob<br/>uploads / results)]
            Q[(Queue<br/>transcribe-jobs)]
            T[(Table<br/>users / credits / jobs)]
        end

        ACR[Container Registry]
    end

    U -->|"1. login, buat job, cek status, beli kredit"| API
    U -->|"2. unggah berkas langsung (SAS)"| BLOB
    API -->|"3. masukkan job"| Q
    API <-->|pengguna, saldo, status| T
    Q -.->|"4. KEDA: jumlah pesan = jumlah worker"| W
    W -->|"5. baca media, tulis hasil"| BLOB
    W -->|"6. potong kredit, update status"| T
    ACR -.->|image| CAE

    MT[Midtrans Snap<br/>sandbox]
    U <-->|bayar paket| MT
    API <-->|buat tagihan, cek status| MT
    MT -->|notifikasi pembayaran| API
```

## 3. Kenapa arsitektur ini

Inti masalahnya (dari PR1): **transkripsi itu lambat dan beratnya tidak bisa ditebak**. Kadang tidak ada yang mengunggah, kadang satu kelas mengunggah 20 rekaman sekaligus. Rekaman 1 jam bisa butuh puluhan menit diproses di CPU.

Kalau semuanya dikerjakan di satu server web, pengguna harus menunggu satu request terbuka sampai transkripsi selesai, request lain ikut melambat, dan kapasitasnya tetap, padahal bebannya naik turun.

Arsitektur ini memecah masalah itu menjadi tiga ide:

1. **Pisahkan yang ringan dari yang berat.** `api` hanya mengerjakan hal cepat: login, saldo, mencatat job, memberi status. Pekerjaan berat dikerjakan `worker`. Keduanya di-scale sendiri-sendiri: `api` cukup 1 replika, `worker` 0 sampai 5.
2. **Antrean sebagai penyangga.** `api` tidak menyuruh worker langsung; ia menaruh job di antrean. Kalau 20 job datang sekaligus, antrean menampungnya dan tidak ada yang hilang. Pengguna boleh menutup halaman karena prosesnya asinkron.
3. **Kapasitas mengikuti antrean.** KEDA melihat panjang antrean dan menyalakan worker sesuai kebutuhan, lalu mematikannya saat kosong. Saat sepi, biaya komputasi worker = 0.

Hasilnya cocok dengan materi mata kuliah: service modular, *message queue*, *object storage*, autoscaling berbasis event, *pay-per-use*. Komponennya tetap sedikit sehingga bisa selesai dalam beberapa hari.

### Pola arsitektur lain yang dipertimbangkan

| Pola | Kenapa tidak dipilih |
|---|---|
| **Monolit**: satu server web yang langsung mentranskripsi saat diunggah | Request menggantung puluhan menit, satu server penuh langsung menolak pengguna lain, tidak ada elastisitas. Justru masalah yang mau ditunjukkan solusinya. |
| **Microservices penuh**: service terpisah untuk auth, billing, unggah, pra-proses, ASR, masing-masing dengan DB sendiri | Terlalu banyak bagian untuk tenggat 5 hari. Login dan kredit adalah pekerjaan ringan, jadi cukup di `api`. Pemisahan yang penting adalah ringan vs berat. |
| **Serverless murni** (Azure Functions) | Batas waktu eksekusi dan *cold start* saat memuat model Whisper; transkripsi panjang tidak cocok. |

## 4. Keputusan teknologi

Setiap pilihan dibandingkan dengan alternatif yang wajar, lalu dipilih yang **paling sederhana yang tetap menunjukkan konsep cloud**.

### 4.1 Platform cloud: **Microsoft Azure**
- **Kenapa:** tim punya langganan **Azure for Students** (kredit ±US$100, tanpa kartu kredit). Semua layanan yang dibutuhkan tersedia.
- **Alternatif:** GCP (Cloud Run + Pub/Sub), AWS (ECS/Lambda + SQS). Secara konsep setara, tapi tidak ada kredit yang siap dipakai.

### 4.2 Tempat menjalankan service: **Azure Container Apps**
| Opsi | Kelebihan | Kekurangan | Keputusan |
|---|---|---|---|
| **Container Apps** | Jalankan container tanpa mengurus server/cluster, autoscaling KEDA **bawaan**, bisa scale ke 0, ada kuota gratis bulanan | Kontrol lebih sedikit dari Kubernetes | ✅ **Dipilih** |
| AKS (Kubernetes) | Paling fleksibel, "standar industri" | Node menyala terus (kredit cepat habis), harus pasang & urus KEDA, ingress, dsb. | ❌ terlalu berat untuk 5 hari |
| Azure Functions | Paling sedikit infrastruktur | Batas waktu eksekusi, *cold start* memuat model ASR | ❌ tidak cocok untuk ASR |
| App Service | Mudah untuk web | Autoscale berbasis CPU/jadwal, tidak bisa scale berdasarkan antrean, tidak scale ke 0 | ❌ |
| VM biasa | Bebas penuh | Harus urus OS, tidak elastis, menyala terus | ❌ bukan "cloud-native" |

### 4.3 Bentuk worker: **Container Apps Job (event-driven)**
- **Kenapa:** satu eksekusi = ambil 1 job, proses, selesai, mati. Kodenya sederhana (tanpa loop, tanpa mengurus *shutdown*). Eksekusi tidak dimatikan di tengah jalan saat jumlah worker diturunkan, berbeda dengan Container App biasa yang replikanya bisa dihentikan saat scale-in.
- **Alternatif:** Container App biasa yang terus membaca antrean. Ditolak karena transkripsi panjang bisa terputus saat scale-in.

### 4.4 Autoscaling: **KEDA (bawaan Container Apps)**
- **Kenapa:** autoscaling berbasis CPU tidak cocok. Worker yang belum jalan CPU-nya 0 padahal antrean penuh. KEDA melihat **jumlah pesan di antrean**, jadi worker dinyalakan sebelum ada beban CPU. Sudah tersedia di Container Apps, cukup tulis aturan.
- **Alternatif:** scaling manual (tidak elastis), scaling berbasis CPU (telat bereaksi).

### 4.5 Antrean: **Azure Storage Queue**
| Opsi | Kelebihan | Kekurangan | Keputusan |
|---|---|---|---|
| **Storage Queue** | Satu akun dengan Blob & Table (satu *connection string*), sangat murah, didukung KEDA, pesan bisa "disembunyikan" sampai 7 hari selama diproses | Tanpa *dead-letter queue* otomatis, fitur lebih sedikit | ✅ **Dipilih** |
| Service Bus | Fitur lengkap (DLQ, topik, sesi) | Resource tambahan; kunci pesan maks. 5 menit sehingga transkripsi panjang butuh perpanjangan kunci otomatis | ❌ fiturnya tidak dibutuhkan |
| Redis / RabbitMQ sendiri | Familier | Harus dijalankan & dirawat sendiri | ❌ |

Ketiadaan DLQ ditangani sendiri dengan sederhana: kalau sebuah pesan sudah dicoba 3 kali (`dequeue_count`), job ditandai gagal, kredit dikembalikan, dan pesannya dihapus (§8).

### 4.6 Penyimpanan berkas: **Azure Blob Storage** + unggah langsung dengan **SAS**
- **Kenapa Blob:** *object storage* murah untuk berkas besar. Ini juga komponen yang disebut di PR1.
- **Kenapa unggah langsung dari browser ke Blob (SAS):** berkas sampai 500 MB tidak perlu lewat `api`, jadi `api` tetap ringan dan tidak terkena batas waktu request. SAS = URL berizin sementara (tulis-saja, satu berkas, 1 jam), jadi aman tanpa membuka storage ke publik.
- **Alternatif:** unggah lewat `api` lalu diteruskan ke Blob. Ditolak karena 500 MB melewati `api` boros dan rawan *timeout*.

### 4.7 Database: **Azure Table Storage**
| Opsi | Kelebihan | Kekurangan | Keputusan |
|---|---|---|---|
| **Table Storage** | Sudah ada di Storage Account yang sama, tanpa server, hampir gratis; mendukung **transaksi atomik dalam satu partisi**, cukup untuk saldo kredit (§5.4) | Query terbatas (cari per kunci), tanpa JOIN | ✅ **Dipilih** |
| PostgreSQL Flexible Server | SQL penuh, transaksi bebas | Server menyala terus (~US$12–15/bulan), perlu migrasi skema | ❌ berlebihan untuk 3 tabel sederhana |
| Cosmos DB | Skalabel, ada *free tier* | Resource & konsep tambahan | ❌ |

Data kita hanya 3 tabel yang selalu dicari per pengguna atau per job. Tabel di-*partition* per pengguna, sehingga saldo dan riwayat transaksi seorang pengguna berada di satu partisi dan bisa diubah bersamaan secara atomik.

### 4.8 Bahasa & framework: **Python 3.12 + FastAPI**
- **Kenapa Python:** ekosistem ASR (faster-whisper) ada di Python, jadi `api` dan `worker` memakai bahasa yang sama dan berbagi kode (nama status, aturan kredit, akses tabel).
- **Kenapa FastAPI:** ringan, cepat ditulis, validasi input otomatis, dokumentasi API otomatis (`/docs`) yang berguna untuk demo dan laporan.
- **Alternatif:** Node.js/Express (worker tetap harus Python, jadi dua bahasa), Flask (setara tapi tanpa validasi & docs otomatis), Django (terlalu besar).

### 4.9 Mesin ASR: **faster-whisper** (int8, CPU; `base` / `small` / `medium` sesuai pilihan pengguna)
| Opsi | Kelebihan | Kekurangan | Keputusan |
|---|---|---|---|
| **faster-whisper** | Model Whisper terbuka (sesuai narasi PR1), ±4× lebih cepat dari Whisper asli di CPU, mendukung Indonesia & Inggris, gratis | Lebih lambat dari GPU | ✅ **Dipilih** |
| openai-whisper (asli) | Referensi resmi | Lambat di CPU | ❌ |
| Azure AI Speech | Terkelola, cepat | Berbayar per jam audio, kurang menunjukkan "kita yang menjalankan model" | ⏭ pengembangan lanjutan |
| OpenAI Whisper API | Mudah | Berbayar, data keluar Azure | ❌ |

- **Kenapa CPU:** Azure for Students umumnya tidak punya kuota GPU.
- **Bawaan `small`:** kompromi akurasi vs kecepatan di CPU. Pengguna bisa memilih `base` (Cepat, tarif lebih murah) atau `medium` (Akurat, tarif lebih mahal). Tarif per model ada di PRD §7.4 dan `shared/pricing.py`.
- Model **dimasukkan ke dalam image** saat build (`worker/download_models.py`, build arg `WHISPER_MODELS`), sehingga worker tidak mengunduh model setiap kali jalan.
- Audio dibaca sekali dari WAV hasil ffmpeg lalu diberikan ke whisper sebagai array, jadi tidak bergantung pada PyAV.

### 4.9b Pisah pembicara: **sherpa-onnx** (pyannote segmentation 3.0 + 3D-Speaker ERes2Net)
| Opsi | Kelebihan | Kekurangan | Keputusan |
|---|---|---|---|
| **sherpa-onnx** | Ringan, model ONNX ±45 MB, jalan di CPU tanpa PyTorch, tanpa token | Sedikit di bawah pyannote asli | ✅ **Dipilih** |
| pyannote.audio 3.x | Paling akurat | Butuh PyTorch (image jauh lebih besar), token Hugging Face, lambat di CPU | ❌ |
| Azure AI Speech diarization | Terkelola | Berbayar per jam, worker kita tidak terpakai | ⏭ pengembangan lanjutan |

Cara kerja di worker (`worker/asr.py`): whisper menghasilkan kata + waktunya; sherpa-onnx menghasilkan potongan "siapa bicara kapan"; tiap kata diberi pembicara dengan tumpang tindih waktu terbesar; segmen whisper dipecah saat pembicara berganti; nomor pembicara diurutkan menurut kemunculan pertama. Jumlah pembicara bisa ditebak otomatis (ambang `DIARIZE_THRESHOLD`) atau ditentukan pengguna (2–6).

Uji pada rekaman 45 detik dua suara (`scripts/samples/rapat-dua-orang.mp3`): 11 dari 11 kalimat diberi label benar; proses ±25 detik di laptop (whisper `small` + pisah pembicara, termasuk memuat model).

### 4.10 Pra-proses audio: **ffmpeg / ffprobe**
- **Kenapa:** standar de facto untuk membaca hampir semua format audio/video. `ffprobe` mengukur durasi asli (dasar perhitungan kredit), `ffmpeg` mengubah ke WAV mono 16 kHz untuk Whisper.
- Dijalankan **di dalam worker yang sama** dengan ASR, karena prosesnya cepat dan memisahkannya hanya menambah antrean dan komponen.

### 4.11 Frontend: **React + TypeScript (Vite)**, hasil build disajikan oleh `api`
- **Kenapa:** 7 halaman (PRD §5) dengan bagian yang sama di banyak tempat (kepala aplikasi, saldo, label status, ilustrasi). Komponen React dan tipe TypeScript membuat data job, kredit, dan status konsisten di semua halaman, dan kesalahan ketik tertangkap saat `tsc`. Kode ada di `web/`.
- **Penyajian:** `npm run build` menghasilkan `web/dist/` (±120 KB gzip). Berkas itu disalin ke image `api` (Dockerfile *multi-stage*: tahap Node untuk build, tahap Python untuk jalan) dan disajikan FastAPI. Jadi tetap satu domain, tanpa CORS, dan login tetap memakai cookie biasa. Saat pengembangan, Vite (`localhost:5173`) meneruskan `/api` ke FastAPI (`localhost:8000`).
- **Tampilan:** CSS sendiri ([DESIGN.md](DESIGN.md)), bukan Pico.css, supaya halaman bisnis punya identitas visual: ilustrasi isometrik yang menggambarkan alur unggah → antre → diproses → unduh. Ilustrasi digambar sebagai SVG oleh mesin kecil (`web/src/iso/`), tanpa library 3D dan tanpa berkas gambar besar.
- **Alternatif:** HTML + JavaScript biasa tanpa *build step* (lebih sedikit alat, tapi logika dan markup berulang di tiap halaman). Azure Static Web Apps untuk frontend terpisah (menambah deployment, CORS, dan penanganan token). Three.js untuk 3D sungguhan (menambah ±600 KB dan tidak menambah informasi).

### 4.12 Login: **email + kata sandi, sesi di cookie**
| Opsi | Kelebihan | Kekurangan | Keputusan |
|---|---|---|---|
| **Email + kata sandi buatan sendiri** | Sederhana, sepenuhnya di `api`, cukup 1 tabel | Tanpa reset kata sandi / verifikasi email (di luar cakupan) | ✅ **Dipilih** |
| Microsoft Entra External ID | Login Microsoft/Google, lebih aman | Setup tenant & alur OAuth memakan waktu | ⏭ lanjutan |
| Tanpa login (ID per browser) | Paling cepat | Tidak bisa ada saldo kredit yang aman | ❌ tidak cocok dengan sistem kredit |

Detail:
- Kata sandi di-*hash* dengan **bcrypt**; minimal 8 karakter.
- Setelah login, `api` memasang **JWT di cookie `HttpOnly`, `Secure`, `SameSite=Lax`**, berlaku 7 hari. Karena halaman dan API satu domain, browser mengirim cookie otomatis; JavaScript tidak perlu menyimpan token (lebih aman dari `localStorage`).
- Rahasia penandatangan JWT disimpan sebagai *secret* Container Apps.

### 4.13 Pembayaran: **Midtrans Snap, mode sandbox**
| Opsi | Kelebihan | Kekurangan | Keputusan |
|---|---|---|---|
| **Midtrans Snap (sandbox)** | Payment gateway Indonesia paling umum; satu popup untuk QRIS, GoPay, VA, kartu; sandbox gratis dan tanpa verifikasi merchant; ada simulator pembayaran | Butuh webhook + verifikasi tanda tangan (±1 hari kerja) | ✅ **Dipilih** (disetujui tim) |
| Xendit (test mode) | Setara, API rapi | Kurang umum di tutorial/kampus | ❌ |
| Simulasi (tombol Beli langsung menambah kredit) | Paling cepat | Tidak ada alur pembayaran nyata untuk ditunjukkan | ❌ dipakai hanya sebagai cadangan jika waktu habis |

Detail alur:

1. Pengguna klik **Beli** pada paket → `POST /api/credits/orders` → `api` mencatat order `pending` di tabel `orders`, lalu memanggil **Snap API** Midtrans (pakai *Server Key*) dan mendapat `snap_token`.
2. Browser membuka popup Snap (`snap.js` + *Client Key*) dengan token itu. Pengguna membayar dengan simulator sandbox (QRIS/GoPay/VA).
3. Midtrans mengirim **notifikasi** ke `POST /api/payments/midtrans/notify`. `api`:
   - memverifikasi `signature_key = SHA512(order_id + status_code + gross_amount + ServerKey)`,
   - memastikan ulang lewat **Status API** Midtrans dan mencocokkan `gross_amount` dengan harga paket di order,
   - jika `settlement` (atau `capture` + `fraud_status=accept`): menambah kredit (§5.4, RowKey `topup-{order_id}`) dan menandai order `paid`;
   - jika `expire` / `cancel` / `deny`: menandai order `failed`.
4. Setelah popup ditutup, browser juga memanggil `GET /api/credits/orders/{id}`. `api` mengecek Status API dan menjalankan langkah yang sama. Jalur kedua ini membuat pembayaran tetap jalan di lokal (Midtrans tidak bisa mengirim notifikasi ke `localhost`) dan menjadi cadangan jika notifikasi terlambat.

Kredit **tidak pernah bertambah dua kali** walau notifikasi datang berulang dan jalur kedua ikut berjalan, karena baris `topup-{order_id}` hanya bisa disisipkan sekali (§5.4).

Metode bayar yang ditampilkan: QRIS dan e-wallet untuk semua paket; Virtual Account hanya untuk Reguler & Pro, karena biaya VA flat Rp4.000 terlalu besar untuk paket Rp10.000 ([BUSINESS §9](BUSINESS.md#9-rekomendasi-untuk-keputusan)).

### 4.14 Mekanisme kredit: **potong di worker berdasarkan durasi asli**
Lihat §5 untuk aturannya. Alternatif yang dipertimbangkan:

| Opsi | Kelebihan | Kekurangan | Keputusan |
|---|---|---|---|
| **Cek perkiraan di `api`, potong di worker setelah `ffprobe`** | Biaya pasti sesuai durasi asli; tidak bisa dicurangi dengan memalsukan durasi dari browser; satu titik pemotongan | Kalau saldo ternyata kurang, pengguna baru tahu setelah job diambil worker (jarang, karena sudah dicek di depan) | ✅ **Dipilih** |
| Potong di `api` saat submit berdasarkan durasi dari browser | Pengguna langsung tahu | Durasi dari browser bisa salah/dipalsukan; beberapa format (mis. `.mkv`) tidak bisa dibaca browser | ❌ |
| Tahan (*hold*) saat submit, lalu selesaikan (*settle*) di worker | Paling "benar" secara akuntansi | Dua langkah, status saldo lebih rumit | ❌ berlebihan untuk tubes |
| Kuota per bulan (mis. 60 menit/bulan) tanpa kredit | Paling sederhana | Tidak ada cerita top-up / bisnis | ❌ |

### 4.15 Deploy: **skrip Azure CLI**
- **Kenapa:** semua resource dibuat dengan `infra/provision.sh` dan di-deploy dengan `infra/deploy.sh` (`docker build` + `docker push` ke ACR, lalu `az containerapp create/update`). Bisa diulang dan terdokumentasi, tanpa harus belajar Bicep/Terraform dulu.
- **Region:** Storage dan ACR di `indonesiacentral` (data tetap di Indonesia); Container Apps (`api` + `worker`) di `eastasia`. Langganan Azure for Students tim hanya mengizinkan `japanwest`, `eastasia`, `indonesiacentral`, `indiasouthcentral`, `centralindia`. Per Des 2026 `indonesiacentral` menolak environment Container Apps baru selain mode Express (`ManagedEnvironmentCapacityError`), padahal mode Express tidak mendukung Jobs. Akibatnya worker menarik image dan rekaman lintas region (Hong Kong ↔ Jakarta); untuk skala tubes biayanya kecil.
- **Build di mesin lokal:** langganan Azure for Students menolak ACR Tasks (`az acr build` → `TasksOperationsNotAllowed`), jadi image dibangun dengan Docker di laptop lalu di-push. Image worker ±2 GB karena model ikut dibakar.
- **Alternatif:** klik manual di Portal (tidak bisa diulang), Bicep/Terraform + GitHub Actions (lebih "benar", tapi menambah waktu). Pengembangan lanjutan.

## 5. Sistem kredit

### 5.1 Aturan

| Aturan | Nilai |
|---|---|
| Satuan | **1 kredit = 1 menit audio dengan model Standar**, dibulatkan ke atas per job, minimal 1. Contoh: 12:30 → 13 kredit; 0:40 → 1 kredit. Rumus umum `ceil(menit × tarif)`; tarif Cepat 0,5, Standar 1, Akurat 2, +0,5 bila pembicara dipisah (PRD §7.4). |
| Dasar hitung | Durasi **asli** hasil `ffprobe` di worker, bukan durasi yang dilaporkan browser |
| Bonus pendaftaran | **15 kredit** (dikonfirmasi tim; ±1 rekaman kuliah pendek). Turun dari 30 karena hitungan BEP ([BUSINESS §6](BUSINESS.md#6-break-even-point-bep)). |
| Kapan dipotong | Setelah worker memastikan berkas valid, **sebelum** transkripsi dimulai |
| Gagal karena berkas pengguna (rusak, tanpa audio, terlalu panjang) | **Tidak dipotong** (dicek sebelum pemotongan) |
| Gagal karena sistem, setelah dipotong | **Dikembalikan penuh** otomatis |
| Job dihapus setelah selesai | Tidak dikembalikan |
| Saldo kurang | Job gagal dengan `INSUFFICIENT_CREDIT`, tidak ada yang dipotong |

Kenapa berbasis durasi: biaya komputasi worker sebanding dengan panjang audio, bukan jumlah berkas atau ukuran berkas (video 500 MB bisa saja hanya 5 menit audio). Ini juga cara layanan transkripsi komersial menghitung harga (Rev: per menit), sehingga mudah dibandingkan di laporan.

### 5.2 Paket **[final, RTF diukur 11 Des 2026]**

| Paket | Kredit | Harga | Per menit |
|---|---|---|---|
| Gratis (saat daftar) | 15 | Rp0 | — |
| Hemat | 60 | Rp10.000 | ±Rp167 |
| Reguler | 300 | Rp40.000 | ±Rp133 |
| Pro | 1.000 | Rp120.000 | Rp120 |

Hitungan biaya, margin, BEP, dan laba ada di [BUSINESS.md](BUSINESS.md). Ringkasnya: biaya Azure ±Rp53 per menit audio, margin 54–63% per paket, BEP ±27 pelanggan bayar per bulan.

### 5.3 Alur kredit

```mermaid
flowchart TD
    A[Pengguna pilih berkas] --> B[Browser baca durasi jika bisa<br/>tampilkan perkiraan biaya]
    B --> C{api: saldo ≥ perkiraan?}
    C -- tidak --> C1[Tolak submit: 'Kredit tidak cukup'<br/>+ tautan beli kredit]
    C -- ya / durasi tak terbaca --> D[Job masuk antrean]
    D --> E[worker: ffprobe → durasi asli]
    E --> F{Berkas valid?}
    F -- tidak --> F1[failed, kredit tidak dipotong]
    F -- ya --> G{Potong ceil menit<br/>saldo cukup?}
    G -- tidak --> G1[failed: INSUFFICIENT_CREDIT]
    G -- ya --> H[Transkripsi]
    H -- sukses --> I[completed]
    H -- gagal setelah 3x --> J[failed + kredit dikembalikan]
```

### 5.4 Cara saldo dijaga tetap benar

Tabel `credits` di-*partition* per pengguna. Satu partisi berisi satu baris saldo dan semua baris transaksi pengguna itu. Table Storage bisa mengubah beberapa baris **dalam satu partisi secara atomik** (*entity group transaction*). Jadi setiap perubahan saldo selalu dikerjakan sebagai satu transaksi:

1. ubah baris `balance` dengan syarat **ETag** sama dengan yang terakhir dibaca (*optimistic concurrency*), dan
2. sisipkan baris transaksi dengan **RowKey yang pasti**: `charge-{job_id}`, `refund-{job_id}`, `topup-{id}`, `bonus-signup`.

Akibatnya:
- **Dua job dipotong bersamaan**: salah satu gagal karena ETag berubah, membaca ulang saldo, lalu mencoba lagi. Saldo tidak pernah minus.
- **Pesan antrean diproses dua kali**: baris `charge-{job_id}` sudah ada, transaksi kedua ditolak, sehingga kredit tidak terpotong dua kali.
- **Riwayat selalu cocok dengan saldo**, karena keduanya berubah dalam transaksi yang sama.

## 6. Alur pemrosesan

1. **Buat job.** Browser (sudah login) memanggil `POST /api/jobs` dengan nama berkas, ukuran, bahasa, dan perkiraan durasi (jika browser bisa membacanya). `api` memeriksa format, ukuran, dan **saldo ≥ perkiraan biaya**, menyimpan job `awaiting_upload`, lalu mengembalikan `job_id` dan **URL unggah SAS**.
2. **Unggah.** Browser mengunggah berkas langsung ke Blob dengan URL tersebut (progres ditampilkan).
3. **Ajukan.** Browser memanggil `POST /api/jobs/{id}/submit`. `api` memastikan berkas ada di Blob, mengubah status ke `queued`, lalu memasukkan pesan ke antrean.
4. **Proses.** KEDA melihat ada pesan dan menjalankan satu eksekusi `worker`. Worker:
   1. mengambil pesan dan menyembunyikannya dari worker lain selama 90 menit,
   2. mengubah status ke `processing`,
   3. mengunduh berkas, `ffprobe`: ada audio? durasi ≤ 60 menit? (gagal di sini → `failed`, tidak dipotong),
   4. **memotong kredit** `ceil(durasi/60)` (§5.4); saldo kurang → `failed` (`INSUFFICIENT_CREDIT`),
   5. `ffmpeg` → WAV mono 16 kHz (di disk lokal worker),
   6. faster-whisper → daftar segmen teks + waktu,
   7. menulis `results/{job_id}/segments.json` ke Blob,
   8. mengubah status ke `completed`, menghapus pesan dari antrean, lalu eksekusi selesai.
5. **Ambil hasil.** Halaman detail melakukan polling `GET /api/jobs/{id}` tiap ±5 detik. Setelah `completed`, halaman menampilkan transkrip dan tombol unduh. `api` membentuk `.txt` / `.srt` / `.vtt` dari `segments.json` saat diunduh.

## 7. Data

### 7.1 Tabel (Azure Table Storage)

**`users`**

| Kolom | Isi |
|---|---|
| `PartitionKey` | `"user"` |
| `RowKey` | email (huruf kecil), sehingga login = satu pencarian langsung dan email otomatis unik |
| `user_id` | UUID |
| `name` | nama tampilan |
| `password_hash` | bcrypt |
| `created_at` | |

**`credits`**

| `PartitionKey` | `RowKey` | Kolom lain |
|---|---|---|
| `user_id` | `balance` | `balance` (int) |
| `user_id` | `bonus-signup` / `topup-{uuid}` / `charge-{job_id}` / `refund-{job_id}` | `type` (`bonus`/`topup`/`charge`/`refund`), `amount` (+/−), `balance_after`, `job_id` / `order_id`, `package`, `created_at` |

**`orders`** (pembelian paket)

| Kolom | Isi |
|---|---|
| `PartitionKey` | `"order"` |
| `RowKey` | `order_id` (UUID tanpa tanda hubung, juga dipakai sebagai `order_id` di Midtrans) |
| `user_id` | pemilik order |
| `package`, `credits`, `amount` | paket, jumlah kredit, harga (Rp) saat order dibuat |
| `status` | `pending` / `paid` / `failed` |
| `midtrans_status`, `payment_type` | status & metode terakhir dari Midtrans |
| `created_at`, `paid_at` | |

Partisinya `"order"` karena notifikasi Midtrans hanya membawa `order_id`; `user_id` dibaca dari baris order.

**`jobs`**

| Kolom | Isi |
|---|---|
| `PartitionKey` | `user_id`, sehingga daftar job satu pengguna diambil dengan satu query |
| `RowKey` | `job_id` (UUID) |
| `filename`, `size_bytes`, `content_type` | `filename` hanya untuk tampilan |
| `language` | `id` / `en` |
| `status` | `awaiting_upload` / `queued` / `processing` / `completed` / `failed` |
| `error_code`, `error_message` | diisi jika gagal |
| `estimated_duration_sec` | dari browser, hanya untuk perkiraan |
| `duration_sec` | durasi asli dari `ffprobe` |
| `credits_charged` | kredit yang dipotong (0 jika belum/tidak) |
| `model` | pilihan pengguna: `cepat` / `standar` / `akurat` |
| `diarize`, `speakers` | pisah pembicara; jumlah pembicara (0 = otomatis, setelah selesai = jumlah terdeteksi) |
| `estimated_credits` | perkiraan dari durasi browser, hanya untuk tampilan |
| `process_sec`, `rtf` | lama proses dan *real-time factor*, ditulis worker untuk laporan |
| `created_at`, `queued_at`, `started_at`, `completed_at` | untuk menghitung lama antre & lama proses |

Saat daftar, `api` membuat baris `users`, lalu baris `balance` = 15 dan `bonus-signup` dalam satu transaksi. Kalau langkah kedua gagal, `api` membuatnya saat pengguna pertama kali login.

### 7.2 Status job

```mermaid
stateDiagram-v2
    [*] --> awaiting_upload: job dibuat
    awaiting_upload --> queued: unggahan selesai & diajukan
    awaiting_upload --> failed: tidak diajukan dalam 1 jam
    queued --> processing: worker mengambil job
    processing --> completed: hasil tersimpan
    processing --> failed: berkas bermasalah / kredit kurang / gagal 3 kali
    completed --> [*]
    failed --> [*]
```

Job `awaiting_upload` yang lebih dari 1 jam ditandai `failed` oleh `api` saat daftar job dibaca. Tidak perlu proses terjadwal terpisah.

### 7.3 Kode kesalahan

| `error_code` | Kredit | Pesan untuk pengguna |
|---|---|---|
| `UPLOAD_EXPIRED` | tidak dipotong | Unggahan tidak selesai. Silakan unggah ulang. |
| `UNSUPPORTED_MEDIA` | tidak dipotong | Berkas tidak bisa dibaca. Pastikan berkas audio/video tidak rusak. |
| `NO_AUDIO` | tidak dipotong | Video ini tidak berisi audio. |
| `TOO_LONG` | tidak dipotong | Durasi maksimal 60 menit. |
| `INSUFFICIENT_CREDIT` | tidak dipotong | Kredit tidak cukup (butuh 58, saldo 30). Beli kredit lalu unggah ulang. |
| `PROCESSING_FAILED` | dikembalikan | Transkripsi gagal. Kredit sudah dikembalikan. Silakan coba lagi. |

### 7.4 Blob

| Container | Path | Ditulis oleh | Dihapus |
|---|---|---|---|
| `uploads` | `{job_id}/original` | browser (via SAS) | otomatis setelah 7 hari (lifecycle policy) |
| `results` | `{job_id}/segments.json` | worker | saat job dihapus |

Semua container privat. Path memakai `job_id`, bukan nama berkas pengguna.

### 7.5 Pesan antrean `transcribe-jobs`

```json
{ "job_id": "7f3c…", "user_id": "a91e…" }
```

Detail lain dibaca dari tabel, sehingga pesan tidak bisa basi.

### 7.6 `segments.json`

```json
{
  "job_id": "7f3c…",
  "language": "id",
  "duration_sec": 3492.4,
  "model": "faster-whisper-small-int8",
  "diarize": true,
  "speakers": 2,
  "segments": [
    { "start": 1.02, "end": 6.40, "text": "Selamat pagi semuanya, terima kasih sudah hadir.", "speaker": 1 },
    { "start": 7.10, "end": 14.85, "text": "Pagi. Hari ini kita bahas komputasi awan?", "speaker": 2 }
  ]
}
```

## 8. Kalau ada yang gagal

| Kejadian | Penanganan |
|---|---|
| Berkas rusak, tanpa audio, terlalu panjang | Worker menandai `failed` dengan kode yang sesuai **sebelum** memotong kredit, lalu menghapus pesan. |
| Saldo kurang saat dipotong | `failed` (`INSUFFICIENT_CREDIT`), pesan dihapus. |
| Worker *crash* di tengah proses | Pesan muncul lagi setelah 90 menit dan diproses ulang. Kredit tidak terpotong dua kali (§5.4). |
| Gagal berulang | Jika `dequeue_count` > 3: job `failed` (`PROCESSING_FAILED`), **kredit dikembalikan** (`refund-{job_id}`), pesan dihapus. Antrean tidak macet. |
| Pesan terproses dua kali | Worker cek status dulu; jika sudah `completed`, pesan langsung dihapus. Hasil ditulis ke path yang sama, jadi tulis ulang aman. |
| Eksekusi macet | Batas waktu eksekusi Container Apps Job: 90 menit. |

## 9. API

Semua `/api/*` selain `auth/*` wajib login (cookie sesi). Job milik pengguna lain dijawab **404**.

| Metode & path | Fungsi |
|---|---|
| `GET /`, `/login`, `/dashboard`, … | Halaman web (USERFLOW §1) |
| `POST /api/auth/register` | Daftar → saldo awal 15 kredit |
| `POST /api/auth/login` | Masuk → pasang cookie sesi |
| `POST /api/auth/logout` | Keluar → hapus cookie |
| `GET /api/me` | Nama, email, saldo kredit |
| `GET /api/config` | Pilihan model + tarif, paket, batas berkas, mode pembayaran (publik) |
| `GET /api/credits/packages` | Daftar paket & harga (publik, juga dipakai landing page) |
| `GET /api/credits/transactions` | Riwayat transaksi kredit |
| `POST /api/credits/orders` | Buat order paket → `{ order_id, snap_token }` |
| `GET /api/credits/orders/{id}` | Cek & selesaikan order (cek Status API Midtrans) → `{ status, balance }` |
| `POST /api/payments/midtrans/notify` | Notifikasi Midtrans (publik, diverifikasi dengan `signature_key`) |
| `POST /api/jobs` | Buat job (bahasa, model, pisah pembicara, jumlah pembicara; cek saldo vs perkiraan) → `{ job, upload_url }` |
| `POST /api/jobs/{id}/submit` | Masukkan ke antrean → `202` |
| `GET /api/jobs` | Daftar job milik pengguna |
| `GET /api/jobs/{id}` | Detail & status |
| `GET /api/jobs/{id}/transcript` | Isi `segments.json` untuk ditampilkan |
| `GET /api/jobs/{id}/download?format=txt\|srt\|vtt` | Unduh hasil |
| `DELETE /api/jobs/{id}` | Hapus job & berkasnya (hanya jika tidak sedang diproses) |
| `GET /healthz` | Health check |

## 10. Autoscaling

| Service | Pemicu | Aturan **[usulan]** | Ukuran |
|---|---|---|---|
| `api` | HTTP | min 0 (min 1 saat demo), max 2 | 0,5 vCPU / 1 GiB |
| `worker` | Panjang antrean `transcribe-jobs` (scaler KEDA `azure-queue`) | 1 eksekusi per pesan, maks. 4 paralel, cek antrean tiap 10 detik | 2 vCPU / 4 GiB |

Kuota Container Apps langganan Azure for Students di `eastasia` 10 vCPU. 4 worker × 2 vCPU + `api` maks. 2 × 0,5 vCPU = 9 vCPU. Naikkan `MAX_WORKERS` hanya kalau kuotanya ditambah.

## 11. Keamanan (cukup untuk tubes)

- HTTPS bawaan Container Apps.
- Kata sandi bcrypt; sesi JWT di cookie `HttpOnly` + `Secure` + `SameSite=Lax`.
- Setiap query job dan kredit selalu memakai `user_id` dari sesi, bukan dari input pengguna.
- Storage privat; browser hanya mendapat SAS tulis-saja untuk satu berkas, berlaku 1 jam.
- Notifikasi pembayaran hanya dipercaya jika `signature_key` valid **dan** Status API Midtrans mengonfirmasi; jumlah bayar dicocokkan dengan harga di order.
- *Connection string* Storage, rahasia JWT, dan *Server Key* Midtrans disimpan sebagai **secret Container Apps**, tidak ditulis di kode atau repo (`.env` masuk `.gitignore`).
- Validasi format & ukuran di `api`, validasi isi berkas di worker (`ffprobe`).
- Di luar cakupan (diakui di laporan): reset kata sandi, verifikasi email, batas percobaan login.

## 12. Pemantauan & demo elastisitas

- Log kedua service otomatis masuk **Log Analytics** (bawaan Container Apps). Setiap baris log menyertakan `job_id`.
- Grafik di Azure Portal: jumlah pesan antrean (metrik Storage Queue) dan jumlah eksekusi worker (metrik Container Apps Jobs).
- **Skenario demo:**
  1. antrean kosong, 0 worker;
  2. `scripts/elasticity.py` membuat akun uji (hanya baris saldo, tanpa login), memasukkan N job sekaligus langsung ke Blob + antrean, lalu tiap 10 detik mencatat job menunggu/diproses/selesai dan eksekusi worker (Azure CLI) ke CSV + grafik. `scripts/loadtest.py` melakukan hal serupa lewat api publik (untuk stack lokal);
  3. eksekusi worker naik sampai batas (4), antrean berkurang;
  4. antrean habis, worker kembali 0; saldo akun uji berkurang sesuai total menit;
  5. tangkapan layar grafik, riwayat kredit, dan waktu rata-rata per job untuk laporan.

### 12.1 Hasil uji beban (11 Des 2026)

16 job Standar (rekaman 3 menit) dimasukkan sekaligus. Data: [`docs/data/elastisitas-beban-20261211-1401.csv`](data/elastisitas-beban-20261211-1401.csv).

![Grafik elastisitas](img/elastisitas-beban-20261211-1401.png)

| Ukuran | Hasil |
|---|---|
| Worker paralel maksimum | **4** (batas `MAX_WORKERS`), tercapai <15 detik setelah job masuk |
| Eksekusi worker | 16 (satu per job), masing-masing ±95 detik |
| Semua job selesai | 639 detik (±10,7 menit) untuk 47,5 menit audio |
| RTF median | 0,16 |
| Tunggu median (antre + nyala worker) | 247 detik |
| Total median per job | 278 detik |
| Gagal | 0 |

**Temuan:**
1. **Elastisitas bekerja:** KEDA langsung menyalakan 4 eksekusi, menggantinya begitu satu selesai, dan berhenti setelah antrean habis. Tidak ada job hilang atau dobel.
2. **Waktu nyala mendominasi.** Dari ±95 detik per eksekusi, hanya ±30 detik untuk transkripsi; sisanya deteksi KEDA (polling 10 detik), menyalakan container, dan menarik image ±2 GB dari ACR di Jakarta ke Container Apps di Hong Kong. Karena itu grafik "diproses" sering hanya 1–2 walau 4 worker berjalan.
3. **Ekor panjang:** eksekusi terakhir butuh 3 menit 17 detik (biasanya ±95 detik), kemungkinan mendapat node yang belum punya cache image.

**Perbaikan yang disarankan** (BACKLOG BL-48, BL-49): worker mengambil pesan berikutnya selama antrean belum kosong sebelum keluar (satu kali nyala untuk beberapa job), dan memperkecil image (model `medium` diunduh terpisah atau dihapus) atau memindahkan ACR ke region yang sama.

## 13. Struktur repo & lingkungan lokal

```
Project-ET3204/
├── docs/                 PRD, userflow, arsitektur
├── shared/               kode Python bersama (status, aturan kredit, akses tabel, path Blob)
├── api/                  FastAPI (menyajikan web/dist hasil build)
├── web/                  React + TypeScript (Vite), ilustrasi isometrik
├── worker/               ffprobe/ffmpeg + faster-whisper
├── infra/                provision.sh, deploy.sh
├── scripts/              loadtest.py, rekaman sampel
└── docker-compose.yml    api + worker + Azurite
```

Lokal: `docker-compose` menjalankan **Azurite**, emulator resmi yang mencakup Blob, Queue, dan Table sekaligus, sehingga seluruh alur bisa dicoba tanpa internet dan tanpa biaya. Di lokal worker berjalan sebagai loop biasa; KEDA hanya ada di Azure.

## 14. Estimasi biaya

| Resource | Perkiraan per bulan |
|---|---|
| Container Apps (api + worker) | ~US$0–5. Kuota gratis bulanan ±180.000 vCPU-detik ≈ 25 jam kerja worker 2 vCPU |
| Container Registry (Basic) | ~US$5 |
| Storage Account (Blob + Queue + Table) | < US$1 |
| Log Analytics | ~US$0–2 (pasang *daily cap*) |
| **Total** | **~US$5–10** |

Pasang **budget alert** (mis. US$20) di Azure Cost Management. Angka di atas perkiraan; cek di Azure Pricing Calculator.

## 15. Pengembangan lanjutan (di luar tubes)

- Pembayaran produksi (akun Midtrans terverifikasi, *Production Server Key*).
- Login Microsoft/Google (Entra External ID), reset kata sandi, verifikasi email.
- Pisahkan pra-proses dan ASR menjadi dua worker + dua antrean.
- Azure AI Speech sebagai mesin alternatif + perbandingan biaya/akurasi.
- Managed Identity + Key Vault menggantikan *connection string*.
- Bicep + GitHub Actions.
- Frontend React, editor transkrip, diarisasi pembicara, deteksi bahasa otomatis.

## 16. Keputusan tim (10 Des 2026)

| Pertanyaan | Jawaban |
|---|---|
| Langganan Azure | Azure for Students milik Adhimas. Kuota vCPU perlu dicek. |
| Batas berkas | 500 MB. Durasi 60 menit masih usulan. |
| Bahasa | Indonesia dan Inggris. |
| Tenggat | MVP berjalan di Azure sebelum 15 Des 2026. |
| Kompleksitas | Sesederhana dan serapi mungkin, asal konsep cloud tetap terlihat. |
| Akun | Pakai login sejak awal. |
| Bisnis | Ada landing page dan sistem kredit berbasis durasi rekaman. |
| Pembayaran | Midtrans (sandbox). |
| Bonus daftar | 15 kredit (turun dari 30 setelah hitungan BEP). |
| Paket | Final: Rp10rb/40rb/120rb (RTF terukur 11 Des, margin 80–82%). |
