// Rekaman: "Tata Surya.ogg" oleh Gibransyah, CC BY 3.0, Wikimedia Commons
// https://commons.wikimedia.org/wiki/File:Tata_Surya.ogg (dipotong detik 24,9 sampai 81,9).
// Transkrip dari mesin TranscribeFlow model Akurat (faster-whisper medium) dengan cap waktu per kata,
// ditambah daftar istilah sebagai petunjuk (initial_prompt di bawah). Hasil apa adanya, tidak diketik ulang.
// Tanpa petunjuk, mesin menulis "Ratas Surya" dan "Awan ork".

export const DEMO_AUDIO = {
  src: "/demo/tata-surya.mp3",
  file: "tata-surya.mp3",
  credit: "Gibransyah",
  license: "CC BY 3.0",
  source: "https://commons.wikimedia.org/wiki/File:Tata_Surya.ogg",
  prompt: "Kuliah astronomi tentang Tata Surya: matahari, planet, planet kerdil, satelit alami, asteroid, komet, sabuk Kuiper, awan Oort.",
} as const;

export type DemoWord = readonly [start: number, text: string];
export type DemoSegment = readonly [start: number, end: number, text: string, words: readonly DemoWord[]];

export const DEMO_LENGTH = 57.00;

export const DEMO_PEAKS = [14, 85, 63, 39, 62, 54, 26, 61, 20, 16, 45, 40, 14, 15, 14, 14, 51, 68, 64, 31, 44, 66, 57, 15, 52, 50, 14, 80, 74, 55, 58, 46, 57, 78, 26, 54, 14, 91, 63, 59, 38, 14, 14, 14, 49, 62, 69, 14, 65, 69, 14, 72, 14, 51, 100, 24, 83, 44, 53, 49, 14, 15, 67, 35, 82, 75, 33, 97, 86, 68, 21, 14];

export const DEMO_SEGMENTS: readonly DemoSegment[] = [
  [0.0, 9.58, "Tata Surya adalah kumpulan benda langit yang terdiri atas sebuah bintang yang disebut matahari dan semua objek yang terikat oleh gaya gravitasinya.", [[0.00, "Tata"], [0.64, "Surya"], [1.14, "adalah"], [1.46, "kumpulan"], [1.92, "benda"], [2.20, "langit"], [2.64, "yang"], [2.88, "terdiri"], [3.30, "atas"], [3.72, "sebuah"], [4.06, "bintang"], [4.64, "yang"], [4.84, "disebut"], [5.34, "matahari"], [6.10, "dan"], [6.44, "semua"], [6.68, "objek"], [7.14, "yang"], [7.50, "terikat"], [7.86, "oleh"], [8.26, "gaya"], [8.70, "gravitasinya."]]],
  [12.7, 18.24, "Objek-objek tersebut termasuk 8 buah planet yang sudah diketahui dengan orbit berbentuk elips,", [[12.70, "Objek-objek"], [13.22, "tersebut"], [13.68, "termasuk"], [14.22, "8"], [14.60, "buah"], [14.88, "planet"], [15.20, "yang"], [15.44, "sudah"], [15.74, "diketahui"], [16.44, "dengan"], [16.78, "orbit"], [17.18, "berbentuk"], [17.78, "elips,"]]],
  [18.82, 25.0, "5 planet kerdil atau katai, 173 satelit alami yang telah diindentifikasi,", [[18.82, "5"], [19.12, "planet"], [19.50, "kerdil"], [19.94, "atau"], [20.26, "katai,"], [21.60, "173"], [22.48, "satelit"], [22.88, "alami"], [23.30, "yang"], [23.50, "telah"], [23.74, "diindentifikasi,"]]],
  [25.0, 32.14, "dan jutaan benda langit seperti meteor, asteroid, komet, dan yang lainnya.", [[25.00, "dan"], [25.70, "jutaan"], [26.24, "benda"], [26.46, "langit"], [27.04, "seperti"], [27.68, "meteor,"], [29.06, "asteroid,"], [30.30, "komet,"], [31.20, "dan"], [31.42, "yang"], [31.70, "lainnya."]]],
  [35.27, 47.97, "Tata Surya terbagi menjadi matahari, 4 planet bagian dalam, sabuk asteroid, 4 planet bagian luar, dan di bagian terluar adalah sabuk Kuiper dan piringan tersebar.", [[35.27, "Tata"], [35.49, "Surya"], [35.87, "terbagi"], [36.29, "menjadi"], [36.63, "matahari,"], [38.23, "4"], [38.45, "planet"], [38.81, "bagian"], [39.21, "dalam,"], [40.33, "sabuk"], [40.59, "asteroid,"], [42.03, "4"], [42.25, "planet"], [42.61, "bagian"], [42.97, "luar,"], [44.09, "dan"], [44.21, "di"], [44.31, "bagian"], [44.63, "terluar"], [45.11, "adalah"], [45.57, "sabuk"], [46.03, "Kuiper"], [46.47, "dan"], [46.75, "piringan"], [47.23, "tersebar."]]],
  [49.13, 56.01, "Awan Oort diperkirakan terletak di daerah terjauh yang berjarak sekitar 1000 kali di luar bagian yang terluar.", [[49.13, "Awan"], [49.43, "Oort"], [49.73, "diperkirakan"], [50.49, "terletak"], [50.99, "di"], [51.15, "daerah"], [51.49, "terjauh"], [52.05, "yang"], [52.27, "berjarak"], [52.87, "sekitar"], [53.43, "1000"], [53.77, "kali"], [54.21, "di"], [54.43, "luar"], [54.77, "bagian"], [55.27, "yang"], [55.53, "terluar."]]],
];
