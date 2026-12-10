# Desain tampilan — TranscribeFlow

> Status: **v0.2** (10 Des 2026). Kode ada di `web/` (React + TypeScript). Dokumen terkait: [USERFLOW.md](USERFLOW.md), [ARCHITECTURE.md §4.11](ARCHITECTURE.md#411-frontend-react--typescript-vite-hasil-build-disajikan-oleh-api)

## 1. Arah

Referensinya ada dua: halaman produk yang bersih dan lapang (latar abu dingin, banyak ruang kosong, tipografi besar) dan ilustrasi isometrik bergaris tinta. Isinya tidak meniru keduanya. Ilustrasinya menggambarkan **jalan rekaman di sistem kita sendiri**:

```
ponsel (unggah) ──ban──▶ gudang + antrean ──ban──▶ mesin (worker) ──ban──▶ lembar transkrip (unduh)
```

Kubus kuning = rekaman. Setelah lewat mesin, kubus berubah jadi lembar kertas bergaris. Jadi ilustrasi hero sekaligus menjelaskan arsitektur (Blob, Queue, worker KEDA) ke orang awam dan ke dosen.

Bagian paling berani hanya satu: **pemandangan isometrik di hero**. Bagian lain sengaja tenang.

## 2. Token

| Nama | Nilai | Dipakai untuk |
|---|---|---|
| `--paper` | `#f3f4f7` | latar halaman, abu dingin |
| `--surface` | `#ffffff` | panel, tutup kubus isometrik |
| `--ink` | `#1b2233` | teks utama, garis ilustrasi, tombol utama |
| `--line` | `#dcdfe6` | garis pemisah, tepi panel |
| `--stabilo` | `#ffde59` | **penanda**: kata yang sedang diucapkan, kubus rekaman, tutup tumpukan kredit |
| `--sinyal` | `#3355e0` | tautan dan fokus keyboard saja |

Kuning dipakai seperti stabilo di catatan kuliah: menandai yang sedang aktif, bukan hiasan. Status job punya warna sendiri (hijau selesai, kuning tua antre, biru diproses, merah gagal) yang selalu disertai teks.

**Huruf:** *Bricolage Grotesque* untuk judul (sempit, sedikit nakal, cocok untuk angka besar seperti saldo), *Figtree* untuk isi dan antarmuka. Skala: 12, 14, 16, 18, 21, 24, 36, 48, 60 px. Angka saldo, durasi, dan harga memakai `tabular-nums`.

**Sudut:** 8 px untuk kontrol, 16 px untuk panel, bulat penuh hanya untuk label status. Tombol utama punya "tebal" 3 px di bawahnya dan turun saat ditekan, seperti balok isometrik.

## 3. Ilustrasi isometrik

Semua ilustrasi digambar oleh mesin kecil di `web/src/iso/` (tanpa library):

- `engine.ts`: kelas `Iso`. `box(x, y, z, w, d, h)` menggambar balok: tutup putih, sisi kiri diarsir, sisi kanan abu. Hasilnya pohon simpul biasa, bukan DOM.
- `IsoSvg.tsx`: mengubah pohon itu jadi `<svg>`; tiap SVG punya pola arsir sendiri (`useId`) dan "slot" untuk elemen hidup seperti paket di ban berjalan.
- Proyeksi: `sx = (x − y)·cos30°·u`, `sy = (x + y)·½·u − z·u`.
- Urutan gambar dari belakang ke depan (*painter's algorithm*), cukup karena objeknya sedikit.

| Ilustrasi | Fungsi (`iso/scenes.ts`) | Di mana |
|---|---|---|
| Empat stasiun + ban berjalan + paket bergerak | `heroScene` | landing |
| Lima mesin yang menyala sesuai jumlah rekaman | `scaleScene` | landing, bagian "Ramai atau sepi" |
| Tumpukan kubus kredit (tinggi sebanding paket) | `creditStacks`, `walletScene` | harga, kredit, dasbor |
| Kotak terbuka + berkas melayang | `dropScene` | unggah, kartu "Transkripsi baru" |
| Satu panggung ringkas | `authScene` | masuk, daftar |
| Mesin menunggu | `waitingScene` | detail job saat antre/diproses/gagal |

Efek 3D: pemandangan hero (`HeroScene.tsx`) sedikit miring mengikuti kursor, dan stasiun terangkat saat langkah "Cara kerja" di bawahnya disorot.

## 4. Gerak

- Hanya satu gerak yang berjalan sendiri: paket di ban berjalan hero. Berhenti saat tidak terlihat di layar.
- Gerak lain menjawab tindakan pengguna: tombol putar contoh transkrip (kata disapu stabilo), penggeser jumlah rekaman (mesin naik/turun), kotak unggah terangkat saat berkas diseret.
- `prefers-reduced-motion` dihormati: paket diam, transisi dimatikan.

## 5. Halaman

| Kode | Rute | Komponen (`web/src/pages/`) | Catatan |
|---|---|---|---|
| P1 | `/` | `landing/Landing.tsx` | hero + langkah, contoh hasil (.srt/.txt), simulasi skala, harga, tanya jawab |
| P2 | `/masuk` | `AuthPage.tsx` | |
| P3 | `/daftar` | `AuthPage.tsx` | kotak "15 kredit gratis" di atas formulir |
| P4 | `/dasbor` | `Dasbor.tsx` | saldo dengan tumpukan kubus, tabel job, keadaan kosong |
| P5 | `/unggah` | `Unggah.tsx` | durasi dibaca di browser → perkiraan kredit → peringatan saldo kurang |
| P6 | `/job/:id` | `Job.tsx` | jalur tahap, transkrip yang bisa dicari, unduh .txt/.srt/.vtt |
| P7 | `/kredit` | `Kredit.tsx` | tiga paket, dialog pembayaran (VA hanya Reguler/Pro), riwayat |

P4–P7 berbagi `components/AppLayout.tsx` (kepala aplikasi + saldo). Gaya ada di `web/src/styles/`, dipecah per bagian (dasar, tata letak, ilustrasi, landing, akun, aplikasi).

## 6. Data contoh (sementara)

Sebelum `api` jadi, halaman memakai data contoh di `localStorage` lewat `web/src/lib/api.ts` supaya alur bisa dicoba dan didemokan. Nama dan bentuk fungsinya (`register`, `login`, `createJob`, `buyPack`, …) sudah mengikuti endpoint di [ARCHITECTURE §9](ARCHITECTURE.md#9-api), dan komentar di atas tiap fungsi menyebut endpoint penggantinya. Jadi saat backend siap, yang berubah hanya berkas itu. Transkrip pada job selesai selalu teks contoh yang sama.

Melihat halaman tanpa backend:

```
cd web
npm install
npm run dev
```

lalu buka `http://localhost:5173`. Cek tipe dengan `npm run typecheck`, build dengan `npm run build`.
