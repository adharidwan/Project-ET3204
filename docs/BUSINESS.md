# Analisis Bisnis — TranscribeFlow

> Status: **Draf v0.1** (10 Des 2026)
> Dokumen terkait: [PRD.md](PRD.md), [ARCHITECTURE.md](ARCHITECTURE.md)
> Semua angka dihitung oleh [`scripts/business_model.py`](../scripts/business_model.py). Ubah asumsi di bagian atas skrip, lalu jalankan `python scripts/business_model.py` untuk menghitung ulang.

Dokumen ini menjawab tiga pertanyaan: **berapa biaya melayani 1 menit audio**, **berapa pelanggan yang dibutuhkan agar balik modal (BEP)**, dan **berapa laba di berbagai skala**. Angka harga Azure dan Midtrans diambil dari sumber resmi (Des 2026). Angka perilaku pengguna adalah asumsi dan ditandai jelas.

---

## 1. Ringkasan

| | Nilai |
|---|---|
| Biaya Azure per menit audio | **±Rp53** |
| Harga jual per menit | Rp120–167 (tergantung paket) |
| Margin kotor per paket | **54–63%** setelah biaya Azure & biaya pembayaran |
| Biaya tetap per bulan (produksi) | ±Rp470 ribu, atau ±Rp345 ribu setelah *free grant* Azure |
| **BEP** | **27 pelanggan bayar per bulan** (±270 pendaftar, konversi 10%) |
| Laba pada 100 pelanggan bayar/bulan | **±Rp977 ribu/bulan** |
| Laba pada 250 pelanggan bayar/bulan | **±Rp3,0 juta/bulan** |
| Selama tubes (`api` scale ke 0) | BEP cukup **5 pelanggan bayar** |

**Tiga temuan penting:**

1. **Bonus daftar 30 kredit terlalu mahal.** Kalau konversi hanya 5%, BEP **tidak pernah tercapai**: biaya bonus pengguna gratis lebih besar dari margin pembeli. **Bonus diturunkan ke 15 kredit** (dikonfirmasi tim). Seluruh angka di dokumen ini memakai 15.
2. **Kecepatan worker (RTF) menentukan segalanya.** Pada RTF 0,6 BEP-nya 27 pelanggan; pada RTF 1,0 jadi 246; pada RTF 1,5 tidak pernah untung. RTF harus diukur di hari ke-2 implementasi, lalu harga disesuaikan.
3. **Paket kecil jangan dibayar lewat Virtual Account.** Biaya VA flat Rp4.000 = 40% dari paket Hemat Rp10.000. Paket Hemat cukup QRIS/e-wallet.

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
| **RTF** (waktu proses ÷ durasi audio) | **0,6** | faster-whisper `small` int8 di 2 vCPU. **Wajib diukur.** |
| Overhead per job | 30 detik | unduh berkas, muat model, ffmpeg |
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
| Komputasi worker per menit audio (RTF 0,6 → 36 detik × 2 vCPU / 4 GiB) | Rp50 |
| Overhead per job (30 detik), dibagi rata ke 15 menit | Rp3 |
| Storage | Rp1 |
| **Total** | **±Rp53 / menit** |
| Biaya bonus per pendaftar (15 kredit × 70%) | Rp574 |

Sebagai pembanding: Rev mematok US$1,99/menit (±Rp32.800). Biaya kita ±600× lebih murah karena mesin, bukan manusia, yang mentranskripsi.

## 4. Unit economics per paket

| Paket | Kredit | Harga | Harga/menit | Biaya bayar | Biaya Azure | **Margin** | Margin % |
|---|---|---|---|---|---|---|---|
| Hemat | 60 | Rp10.000 | Rp167 | Rp489 | Rp3.206 | **Rp6.305** | 63% |
| Reguler | 300 | Rp40.000 | Rp133 | Rp756 | Rp16.031 | **Rp23.213** | 58% |
| Pro | 1.000 | Rp120.000 | Rp120 | Rp1.468 | Rp53.438 | **Rp65.094** | 54% |
| **Rata-rata** | 250 | Rp33.000 | | Rp694 | Rp13.359 | **Rp18.947** | 57% |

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
| Semua pembeli pengguna baru (tiap pembeli menanggung bonus 10 pendaftar) | **27** | **5** |
| Semua pembeli pelanggan lama (tanpa biaya bonus) | **19** | **5** |

Cara hitung (produksi, pengguna baru):
- kontribusi per pembeli = margin Rp18.947 − (10 pendaftar × Rp574 bonus) = **Rp13.207**
- biaya tetap bersih = Rp469.229 − Rp124.740 = **Rp344.489**
- BEP = 344.489 ÷ 13.207 = 26,1 → **27 pembeli/bulan** (±270 pendaftar/bulan)

### Sensitivitas: konversi × bonus daftar

| Konversi \ Bonus | 10 kredit | **15 kredit** | 30 kredit |
|---|---|---|---|
| 5% | 32 | 47 | **tidak tercapai** |
| 10% | 23 | **27** | 44 |
| 20% | 21 | 22 | 26 |

Kesimpulan: bonus 30 kredit hanya aman jika konversi tinggi (≥ 10%). Bonus 15 kredit (±1 rekaman kuliah pendek) tetap cukup untuk mencoba layanan dan jauh lebih aman.

### Sensitivitas: kecepatan worker (RTF)

| RTF | Biaya per menit | BEP |
|---|---|---|
| 0,3 | Rp28 | 16 |
| **0,6** | **Rp53** | **27** |
| 1,0 | Rp87 | 246 |
| 1,5 | Rp128 | tidak tercapai |

Kesimpulan: kalau ternyata RTF ≥ 1 (worker lebih lambat dari durasi audio), harga paket harus naik, atau model diganti `base`, atau worker memakai CPU lebih besar. Karena itu **RTF diukur paling lambat 11 Des**, dan harga paket difinalkan setelahnya.

## 7. Skenario laba per bulan (produksi)

| Pembeli | Pendaftar | Pendapatan | Biaya bayar | Azure variabel | Bonus | Biaya tetap | *Free grant* | **Laba** |
|---|---|---|---|---|---|---|---|---|
| 10 | 100 | Rp330.000 | Rp6.937 | Rp133.595 | Rp57.357 | Rp469.229 | −Rp124.740 | **−Rp212.378** |
| 25 | 250 | Rp825.000 | Rp17.342 | Rp333.987 | Rp143.393 | Rp469.229 | −Rp124.740 | **−Rp14.212** |
| 50 | 500 | Rp1.650.000 | Rp34.685 | Rp667.975 | Rp286.786 | Rp469.229 | −Rp124.740 | **Rp316.065** |
| 100 | 1.000 | Rp3.300.000 | Rp69.370 | Rp1.335.950 | Rp573.573 | Rp469.229 | −Rp124.740 | **Rp976.618** |
| 250 | 2.500 | Rp8.250.000 | Rp173.425 | Rp3.339.875 | Rp1.433.932 | Rp469.229 | −Rp124.740 | **Rp2.958.279** |
| 500 | 5.000 | Rp16.500.000 | Rp346.850 | Rp6.679.750 | Rp2.867.865 | Rp469.229 | −Rp124.740 | **Rp6.261.046** |

Setelah melewati BEP, laba tumbuh hampir linear, sekitar **Rp13 ribu per pembeli tambahan**. Biaya tetap sangat kecil karena worker scale ke 0. Inilah keuntungan arsitektur *pay-per-use*: biaya terbesar ikut naik-turun bersama pendapatan.

## 8. Kebutuhan resource

| Pembeli/bulan | Menit audio/bulan | Jam kerja worker | Worker paralel saat jam sibuk | Cukup dengan maks. 5? |
|---|---|---|---|---|
| 10 | 3.550 | 37 | 1 | ya |
| 50 | 17.750 | 187 | 1 | ya |
| 100 | 35.500 | 375 | 2 | ya |
| 250 | 88.750 | 937 | 4 | ya |
| 500 | 177.500 | 1.874 | 8 | **tidak** → naikkan maks. ke 10 (butuh kuota 20 vCPU) |

Satu worker (2 vCPU, RTF 0,6) memproses ±100 menit audio per jam. Sampai ±250 pembeli/bulan, arsitektur sekarang (maks. 5 worker) sudah cukup. Di atas itu cukup menaikkan angka maks. di aturan KEDA dan kuota vCPU; tidak perlu mengubah arsitektur.

## 9. Rekomendasi untuk keputusan

| Item | Usulan awal | Rekomendasi setelah dihitung | Alasan |
|---|---|---|---|
| Bonus daftar | 30 kredit | **15 kredit** ✅ dikonfirmasi | 30 kredit membuat BEP tidak tercapai jika konversi 5% |
| Harga paket | Hemat Rp10rb / Reguler Rp40rb / Pro Rp120rb | **Tetap**, finalkan setelah RTF diukur | Margin 54–63% pada RTF 0,6 |
| Metode bayar | — | **QRIS + e-wallet** untuk semua paket; **VA hanya Reguler & Pro** | Biaya VA flat Rp4.000 terlalu besar untuk paket Rp10rb |
| Pembayaran | Simulasi | **Midtrans Snap mode sandbox** | Disetujui tim; detail di ARCHITECTURE §4.13 |
| `api` saat tubes | — | **scale ke 0** (min 1 hanya saat demo) | Biaya tetap turun dari ±Rp470rb ke ±Rp130rb |

## 10. Batasan analisis

- RTF, konversi, campuran paket, dan pemakaian bonus adalah **asumsi**. Ganti dengan angka nyata setelah uji coba.
- Harga Azure memakai region Southeast Asia dan bisa berubah. Cek ulang dengan Azure Pricing Calculator.
- Tenaga tim, pemasaran, dan pajak tidak dihitung, sehingga ini analisis **kontribusi operasional**, bukan laba bersih usaha.
- Kredit yang dibeli tapi tidak terpakai tidak dihitung sebagai keuntungan (konservatif).
