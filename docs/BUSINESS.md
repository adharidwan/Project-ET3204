# Analisis Bisnis — TranscribeFlow

> Status: **v0.2** (11 Des 2026): RTF dan waktu nyala worker diganti angka terukur di Azure ([data](data/rtf-2026-12-11.md)); tarif per model ikut dihitung.
> Dokumen terkait: [PRD.md](PRD.md), [ARCHITECTURE.md](ARCHITECTURE.md)
> Semua angka dihitung oleh [`scripts/business_model.py`](../scripts/business_model.py). Ubah asumsi di bagian atas skrip, lalu jalankan `python scripts/business_model.py` untuk menghitung ulang.

Dokumen ini menjawab tiga pertanyaan: **berapa biaya melayani 1 menit audio**, **berapa pelanggan yang dibutuhkan agar balik modal (BEP)**, dan **berapa laba di berbagai skala**. Angka harga Azure dan Midtrans diambil dari sumber resmi (Des 2026). Angka perilaku pengguna adalah asumsi dan ditandai jelas.

---

## 1. Ringkasan

| | Nilai |
|---|---|
| Biaya Azure per menit audio (campuran model, terukur) | **±Rp22** |
| Harga jual per kredit | Rp120–167 (tergantung paket); 1 kredit = 1 menit model Standar |
| Margin kotor per paket | **80–82%** setelah biaya Azure & biaya pembayaran |
| Biaya tetap per bulan (produksi) | ±Rp470 ribu, atau ±Rp345 ribu setelah *free grant* Azure |
| **BEP** | **15 pelanggan bayar per bulan** (±150 pendaftar, konversi 10%) |
| Laba pada 100 pelanggan bayar/bulan | **±Rp2,1 juta/bulan** |
| Laba pada 250 pelanggan bayar/bulan | **±Rp5,7 juta/bulan** |
| Selama tubes (`api` scale ke 0) | BEP cukup **5 pelanggan bayar** |

**Tiga temuan penting:**

1. **Worker jauh lebih cepat dari asumsi.** RTF terukur Standar 0,17 (asumsi awal 0,6), Akurat 0,46, Akurat + pisah pembicara 0,72. Biaya per menit turun dari ±Rp53 ke ±Rp22 dan BEP dari 27 ke 15 pembeli. Harga paket **tidak perlu naik**; justru ada ruang promo.
2. **Biaya terbesar per job sekarang waktu nyala worker, bukan transkripsi.** Container menyala ±60–70 detik (tarik image ±2 GB lintas region) sebelum memproses. Untuk rekaman 15 menit itu ±Rp6 per menit, lebih mahal dari transkripsi model Cepat. Image lebih kecil atau region yang sama dengan ACR langsung menurunkan biaya ini.
3. **Paket kecil jangan dibayar lewat Virtual Account.** Biaya VA flat Rp4.000 = 40% dari paket Hemat Rp10.000. Paket Hemat cukup QRIS/e-wallet.

Bonus daftar 15 kredit (turun dari 30, dikonfirmasi tim) tetap dipakai. Dengan biaya per menit yang baru, bonus 30 kredit pun aman (BEP 16–19), tapi 15 sudah cukup untuk mencoba satu rekaman.

## 2. Asumsi

### 2.1 Harga resmi (bukan asumsi)

| Item | Harga | Sumber |
|---|---|---|
| Container Apps, vCPU aktif | US$0,000034 / vCPU-detik | Azure Retail Prices API, Southeast Asia |
| Container Apps, memori aktif | US$0,000004 / GiB-detik | sda |
| Container Apps, vCPU / memori idle | US$0,000004 / detik | sda |
| *Free grant* Container Apps | 180.000 vCPU-detik + 360.000 GiB-detik / bulan | halaman harga Container Apps |
| Container Apps Jobs | ditagih tarif aktif hanya selama eksekusi berjalan | sda |
| Container Registry Basic | US$0,1666 / hari | Azure Retail Prices API |
| Log Analytics | 5 GB pertama gratis, lalu US$2,99 / GB | Azure Retail Prices API |
| Midtrans QRIS | 0,7% (sudah termasuk PPN) | midtrans.com/pricing |
| Midtrans GoPay | 2% (sudah termasuk PPN) | sda |
| Midtrans Virtual Account | Rp4.000 / transaksi (belum PPN) | sda |

### 2.2 Asumsi teknis

| Asumsi | Nilai | Catatan |
|---|---|---|
| Kurs | Rp16.500 / US$ | |
| Ukuran worker | 2 vCPU / 4 GiB | ARCHITECTURE §10 |
| **RTF** (waktu proses ÷ durasi audio) | **terukur per model**, lihat §3.1 | faster-whisper int8 + sherpa-onnx di 2 vCPU, Azure `eastasia`, 11 Des 2026 |
| Campuran pemakaian kredit | Standar 60%, Standar + pisah 15%, Cepat 10%, Akurat 10%, Akurat + pisah 5% | asumsi; Standar adalah pilihan bawaan |
| Overhead per job | 70 detik | **terukur**: deteksi KEDA + nyala container + tarik image; dianggap ditagih semua (konservatif) |
| Rata-rata durasi rekaman | 15 menit | |
| Ukuran unggahan | 10 MB per menit, disimpan 7 hari | campuran audio & video |
| Harga Blob Hot LRS | US$0,02 / GB-bulan | belum dicek di API; dampaknya < Rp1/menit |
| `api` saat produksi | 0,5 vCPU / 1 GiB, selalu menyala, 10% waktu aktif | saat tubes: scale ke 0 |
| Log | 6 GB / bulan | |
| Domain | Rp200.000 / tahun | |

### 2.3 Asumsi bisnis

| Asumsi | Nilai | Catatan |
|---|---|---|
| Bonus daftar | **15 kredit** (dikonfirmasi tim, turun dari 30) | lihat §6 |
| Pemakaian bonus | 70% (±10 menit) | |
| **Konversi** pendaftar → pembeli | **10%** | |
| Campuran paket | Hemat 50%, Reguler 40%, Pro 10% | rata-rata Rp33.000 & 250 kredit per pembeli |
| Pemakaian kredit terbeli | 100% | konservatif; kenyataannya ada kredit yang tidak terpakai (*breakage*), jadi laba asli lebih besar |
| Metode bayar | QRIS 70%, GoPay 20%, VA 10% | |
| Pembeli | 1 paket per bulan; **semua dianggap pengguna baru** | konservatif: setiap pembeli ikut menanggung bonus 10 pendaftar gratis |
| Jam sibuk | 50% volume harian datang dalam 4 jam | untuk menghitung jumlah worker |

**Tidak dihitung:** gaji/tenaga tim, pemasaran berbayar, pajak (PPh Final UMKM 0,5% dari omzet, PPN), biaya merchant di luar transaksi.

## 3. Biaya per menit audio

| Komponen | Nilai |
|---|---|
| Komputasi worker per kredit (RTF efektif 0,18 × 60 detik × 2 vCPU / 4 GiB) | Rp15 |
| Overhead per job (70 detik), dibagi rata ke 15 menit | Rp6 |
| Storage | Rp1 |
| **Total** | **±Rp22 / kredit** |
| Biaya bonus per pendaftar (15 kredit × 70%) | Rp261 |

Sebagai pembanding: Rev mematok US$1,99/menit (±Rp32.800). Biaya kita ±1.500× lebih murah karena mesin, bukan manusia, yang mentranskripsi.

### 3.1 Biaya komputasi per pilihan model (terukur)

| Pilihan | RTF | Kredit/menit | Biaya worker per menit audio | Biaya per kredit |
|---|---|---|---|---|
| Cepat (`base`) | 0,04 | 0,5 | Rp3 | Rp7 |
| Standar (`small`) | 0,17 | 1 | Rp14 | Rp14 |
| Akurat (`medium`) | 0,46 | 2 | Rp38 | Rp19 |
| Cepat + pisah pembicara | 0,24 | 1 | Rp20 | Rp20 |
| Standar + pisah pembicara | 0,32 | 1,5 | Rp27 | Rp18 |
| Akurat + pisah pembicara | 0,72 | 2,5 | Rp60 | Rp24 |

Tarif per model sudah seimbang: biaya per kredit Rp7–24, jauh di bawah harga jual Rp120–167 per kredit. Pilihan termahal bagi kita (Akurat + pisah, Rp24/kredit) tetap bermargin >75%. "RTF efektif per kredit" 0,18 adalah rata-rata tertimbang RTF ÷ kredit per menit memakai campuran di §2.2.

## 4. Unit economics per paket

| Paket | Kredit | Harga | Harga/kredit | Biaya bayar | Biaya Azure | **Margin** | Margin % |
|---|---|---|---|---|---|---|---|
| Hemat | 60 | Rp10.000 | Rp167 | Rp489 | Rp1.327 | **Rp8.184** | 82% |
| Reguler | 300 | Rp40.000 | Rp133 | Rp756 | Rp6.637 | **Rp32.607** | 82% |
| Pro | 1.000 | Rp120.000 | Rp120 | Rp1.468 | Rp22.124 | **Rp96.408** | 80% |
| **Rata-rata** | 250 | Rp33.000 | | Rp694 | Rp5.531 | **Rp26.775** | 81% |

"Biaya bayar" = rata-rata tertimbang biaya Midtrans sesuai campuran metode bayar.

## 5. Biaya tetap per bulan

| Item | Produksi | Mode tubes |
|---|---|---|
| `api` selalu menyala (0,5 vCPU / 1 GiB) | Rp320.760 | Rp0 (scale ke 0) |
| Container Registry Basic | Rp82.467 | Rp82.467 |
| Log Analytics (6 GB) | Rp49.335 | Rp49.335 |
| Domain | Rp16.667 | — |
| **Total** | **Rp469.229** | **Rp131.802** |
| *Free grant* Container Apps (maks.) | −Rp124.740 | −Rp124.740* |

\* *Free grant* hanya memotong pemakaian Container Apps yang nyata. Saat tubes `api` mati saat idle, jadi grant hanya memotong biaya worker.

## 6. Break-even point (BEP)

BEP = jumlah pelanggan bayar per bulan agar laba ≥ 0.

| Kondisi | Produksi | Mode tubes |
|---|---|---|
| Semua pembeli pengguna baru (tiap pembeli menanggung bonus 10 pendaftar) | **15** | **5** |
| Semua pembeli pelanggan lama (tanpa biaya bonus) | **13** | **5** |

Cara hitung (produksi, pengguna baru):
- kontribusi per pembeli = margin Rp26.775 − (10 pendaftar × Rp261 bonus) = **Rp24.165**
- biaya tetap bersih = Rp469.229 − Rp124.740 = **Rp344.489**
- BEP = 344.489 ÷ 24.165 = 14,3 → **15 pembeli/bulan** (±150 pendaftar/bulan)

BEP sekarang hampir seluruhnya ditentukan biaya tetap (terutama `api` selalu menyala), bukan biaya transkripsi.

### Sensitivitas: konversi × bonus daftar

| Konversi \ Bonus | 10 kredit | **15 kredit** | 30 kredit |
|---|---|---|---|
| 5% | 16 | 16 | 19 |
| 10% | 14 | **15** | 16 |
| 20% | 14 | 14 | 14 |

Dengan RTF terukur, bonus daftar tidak lagi berbahaya; versi v0.1 (RTF 0,6) menunjukkan bonus 30 kredit pada konversi 5% membuat BEP tidak tercapai.

### Sensitivitas: kecepatan worker (RTF efektif per kredit)

| RTF | Biaya per menit | BEP |
|---|---|---|
| **0,18 (terukur)** | **Rp22** | **15** |
| 0,3 | Rp32 | 17 |
| 0,6 (asumsi v0.1) | Rp57 | 30 |
| 1,0 | Rp90 | tidak tercapai |

Batas aman: selama RTF efektif di bawah ±0,6, harga paket sekarang tetap untung. Rekaman manusia yang lebih berisik atau lebih panjang bisa menggeser RTF, jadi `scripts/rtf_report.py` dijalankan ulang setelah ada data pengguna.

## 7. Skenario laba per bulan (produksi)

| Pembeli | Pendaftar | Pendapatan | Biaya bayar | Azure variabel | Bonus | Biaya tetap | *Free grant* | **Laba** |
|---|---|---|---|---|---|---|---|---|
| 10 | 100 | Rp330.000 | Rp6.937 | Rp55.309 | Rp26.140 | Rp469.229 | −Rp124.740 | **−Rp102.875** |
| 25 | 250 | Rp825.000 | Rp17.342 | Rp138.273 | Rp65.351 | Rp469.229 | −Rp124.740 | **Rp259.545** |
| 50 | 500 | Rp1.650.000 | Rp34.685 | Rp276.546 | Rp130.702 | Rp469.229 | −Rp124.740 | **Rp863.579** |
| 100 | 1.000 | Rp3.300.000 | Rp69.370 | Rp553.091 | Rp261.404 | Rp469.229 | −Rp124.740 | **Rp2.071.646** |
| 250 | 2.500 | Rp8.250.000 | Rp173.425 | Rp1.382.728 | Rp653.511 | Rp469.229 | −Rp124.740 | **Rp5.695.848** |
| 500 | 5.000 | Rp16.500.000 | Rp346.850 | Rp2.765.455 | Rp1.307.021 | Rp469.229 | −Rp124.740 | **Rp11.736.185** |

Setelah melewati BEP, laba tumbuh hampir linear, sekitar **Rp24 ribu per pembeli tambahan**. Biaya tetap sangat kecil karena worker scale ke 0. Inilah keuntungan arsitektur *pay-per-use*: biaya terbesar ikut naik-turun bersama pendapatan.

## 8. Kebutuhan resource

| Pembeli/bulan | Menit audio/bulan | Jam kerja worker | Worker paralel saat jam sibuk | Cukup dengan maks. 4? |
|---|---|---|---|---|
| 10 | 3.550 | 15 | 1 | ya |
| 50 | 17.750 | 76 | 1 | ya |
| 100 | 35.500 | 152 | 1 | ya |
| 250 | 88.750 | 380 | 2 | ya |
| 500 | 177.500 | 760 | 3 | ya |

Satu worker (2 vCPU, RTF efektif 0,18) memproses ±5 jam audio per jam. Batas 4 worker (kuota 10 vCPU Azure for Students) cukup sampai ±500 pembeli/bulan. Yang membatasi saat lonjakan justru **waktu tunggu**, bukan kapasitas: tiap worker baru butuh ±1 menit untuk menyala (lihat uji beban di ARCHITECTURE §12).

## 9. Rekomendasi untuk keputusan

| Item | Usulan awal | Rekomendasi setelah dihitung | Alasan |
|---|---|---|---|
| Bonus daftar | 30 kredit | **15 kredit** ✅ dikonfirmasi | 30 kredit membuat BEP tidak tercapai jika konversi 5% |
| Harga paket | Hemat Rp10rb / Reguler Rp40rb / Pro Rp120rb | **Tetap** ✅ RTF sudah diukur | Margin 80–82% pada RTF terukur |
| Tarif per model | Cepat 0,5 / Standar 1 / Akurat 2 kredit per menit, pisah pembicara +0,5 | **Tetap** | Biaya per kredit Rp7–24 di semua pilihan (§3.1) |
| Metode bayar | — | **QRIS + e-wallet** untuk semua paket; **VA hanya Reguler & Pro** | Biaya VA flat Rp4.000 terlalu besar untuk paket Rp10rb |
| Pembayaran | Simulasi | **Midtrans Snap mode sandbox** | Disetujui tim; detail di ARCHITECTURE §4.13 |
| `api` saat tubes | — | **scale ke 0** (min 1 hanya saat demo; sekarang min 1, kembalikan setelah presentasi) | Biaya tetap turun dari ±Rp470rb ke ±Rp130rb |

## 10. Batasan analisis

- RTF diukur dari satu rekaman 3 menit per pilihan (TTS, 2 pembicara). Konversi, campuran paket, campuran model, dan pemakaian bonus masih **asumsi**. Ganti dengan angka nyata setelah uji coba.
- Harga Azure memakai region Southeast Asia, sedangkan worker sebenarnya di East Asia; harga per region bisa berbeda. Cek ulang dengan Azure Pricing Calculator.
- Tenaga tim, pemasaran, dan pajak tidak dihitung, sehingga ini analisis **kontribusi operasional**, bukan laba bersih usaha.
- Kredit yang dibeli tapi tidak terpakai tidak dihitung sebagai keuntungan (konservatif).
