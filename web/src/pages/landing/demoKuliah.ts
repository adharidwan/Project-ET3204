// Dibuat dari scripts/samples/uji/kuliah-id.mp3 (suara TTS) lewat worker, model Akurat, cap waktu per kata.
// Teks apa adanya dari mesin (termasuk "Awan" berhuruf besar), bukan diketik ulang.

export type DemoWord = readonly [start: number, text: string];
export type DemoSegment = readonly [start: number, end: number, text: string, words: readonly DemoWord[]];

export const DEMO_LENGTH = 70.59;

export const DEMO_PEAKS = [16, 48, 14, 71, 63, 48, 53, 47, 35, 55, 41, 54, 61, 19, 14, 52, 56, 65, 15, 71, 55, 34, 43, 35, 14, 52, 68, 60, 78, 14, 66, 48, 14, 58, 74, 51, 52, 33, 40, 47, 79, 61, 64, 86, 100, 51, 22, 47, 73, 15, 69, 82, 71, 80, 38, 74, 46, 60, 63, 56, 14, 62, 54, 51, 51, 14, 66, 50, 61, 14, 22, 14];

export const DEMO_SEGMENTS: readonly DemoSegment[] = [
  [0.0, 1.9, "Selamat pagi semuanya.", [[0.00, "Selamat"], [0.66, "pagi"], [1.02, "semuanya."]]],
  [2.5, 9.32, "Hari ini kita akan membahas komputasi Awan dan mengapa banyak perusahaan memindahkan aplikasinya ke sana.", [[2.50, "Hari"], [2.64, "ini"], [3.04, "kita"], [3.36, "akan"], [3.74, "membahas"], [4.24, "komputasi"], [5.00, "Awan"], [5.40, "dan"], [5.84, "mengapa"], [6.26, "banyak"], [6.64, "perusahaan"], [7.22, "memindahkan"], [7.86, "aplikasinya"], [8.64, "ke"], [8.82, "sana."]]],
  [9.94, 18.12, "Komputasi Awan adalah cara menyewa server, penyimpanan, dan jaringan dari penyedia, lalu membayar sesuai pemakaian.", [[9.94, "Komputasi"], [10.62, "Awan"], [11.02, "adalah"], [11.40, "cara"], [11.68, "menyewa"], [12.12, "server,"], [13.04, "penyimpanan,"], [14.18, "dan"], [14.36, "jaringan"], [14.86, "dari"], [15.02, "penyedia,"], [16.02, "lalu"], [16.18, "membayar"], [16.70, "sesuai"], [17.12, "pemakaian."]]],
  [18.66, 23.34, "Bayangkan sebuah aplikasi transkripsi yang dipakai mahasiswa menjelang ujian.", [[18.66, "Bayangkan"], [19.16, "sebuah"], [19.56, "aplikasi"], [20.26, "transkripsi"], [21.12, "yang"], [21.36, "dipakai"], [21.78, "mahasiswa"], [22.48, "menjelang"], [22.90, "ujian."]]],
  [24.1, 28.62, "Pada malam hari, ratusan orang mengunggah rekaman kuliah secara bersamaan.", [[24.10, "Pada"], [24.38, "malam"], [24.70, "hari,"], [25.52, "ratusan"], [25.90, "orang"], [26.20, "mengunggah"], [26.68, "rekaman"], [27.16, "kuliah"], [27.54, "secara"], [28.00, "bersamaan."]]],
  [28.62, 36.06, "Kalau kita memakai satu server saja, antrean akan sangat panjang dan banyak pengguna menunggu berjam-jam.", [[28.62, "Kalau"], [29.56, "kita"], [29.94, "memakai"], [30.42, "satu"], [30.78, "server"], [31.12, "saja,"], [32.28, "antrean"], [32.62, "akan"], [32.96, "sangat"], [33.36, "panjang"], [33.80, "dan"], [34.08, "banyak"], [34.42, "pengguna"], [34.84, "menunggu"], [35.24, "berjam"], [35.72, "-jam."]]],
  [36.68, 45.88, "Dengan komputasi Awan, sistem bisa menambah mesin secara otomatis ketika antrean bertambah, kemudian mematikannya kembali ketika sepi.", [[36.68, "Dengan"], [37.04, "komputasi"], [37.72, "Awan,"], [38.74, "sistem"], [38.94, "bisa"], [39.30, "menambah"], [39.78, "mesin"], [40.26, "secara"], [40.78, "otomatis"], [41.44, "ketika"], [41.84, "antrean"], [42.34, "bertambah,"], [43.38, "kemudian"], [43.78, "mematikannya"], [44.50, "kembali"], [45.00, "ketika"], [45.44, "sepi."]]],
  [46.48, 48.8, "Konsep ini disebut elastisitas.", [[46.48, "Konsep"], [46.96, "ini"], [47.32, "disebut"], [47.72, "elastisitas."]]],
  [48.8, 59.42, "Ada beberapa model layanan yang perlu kalian ingat, yaitu infrastruktur sebagai layanan, platform sebagai layanan, dan perangkat lunak sebagai layanan.", [[48.80, "Ada"], [49.72, "beberapa"], [50.22, "model"], [50.58, "layanan"], [51.00, "yang"], [51.26, "perlu"], [51.54, "kalian"], [51.84, "ingat,"], [52.74, "yaitu"], [53.20, "infrastruktur"], [54.00, "sebagai"], [54.38, "layanan,"], [55.40, "platform"], [55.86, "sebagai"], [56.28, "layanan,"], [57.36, "dan"], [57.56, "perangkat"], [57.98, "lunak"], [58.34, "sebagai"], [58.72, "layanan."]]],
  [60.08, 64.4, "Minggu depan kita akan mencoba membuat aplikasi sederhana di Azure.", [[60.08, "Minggu"], [60.44, "depan"], [60.80, "kita"], [61.08, "akan"], [61.42, "mencoba"], [61.94, "membuat"], [62.38, "aplikasi"], [63.12, "sederhana"], [63.66, "di"], [63.92, "Azure."]]],
  [65.14, 68.78, "Jangan lupa membaca bab berikutnya sebelum kelas dimulai.", [[65.14, "Jangan"], [65.46, "lupa"], [65.74, "membaca"], [66.26, "bab"], [66.46, "berikutnya"], [67.12, "sebelum"], [67.56, "kelas"], [67.72, "dimulai."]]],
  [68.98, 69.72, "Terima kasih.", [[68.98, "Terima"], [69.32, "kasih."]]],
];
