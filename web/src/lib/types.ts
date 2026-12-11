/* Tipe data yang dipakai halaman. Bentuknya mengikuti tabel di ARCHITECTURE §7. */

export type Lang = "id" | "en";

export type JobStatus = "awaiting_upload" | "queued" | "processing" | "completed" | "failed";

export type ErrorCode =
  | "UPLOAD_EXPIRED"
  | "UNSUPPORTED_MEDIA"
  | "NO_AUDIO"
  | "TOO_LONG"
  | "INSUFFICIENT_CREDIT"
  | "PROCESSING_FAILED";

export interface User {
  name: string;
  email: string;
}

export interface Job {
  id: string;
  file: string;
  sizeMb: number;
  /** detik; null bila belum terbaca */
  duration: number | null;
  lang: Lang;
  /** id model: cepat / standar / akurat */
  model: string;
  /** pembicara dipisahkan (Pembicara 1, 2, ...) */
  diarize: boolean;
  /** jumlah pembicara: pilihan pengguna atau hasil deteksi; null = otomatis/belum */
  speakers: number | null;
  /** kredit terpakai; null bila belum dipotong */
  credits: number | null;
  /** perkiraan kredit dari durasi yang dibaca browser */
  estimate: number | null;
  status: JobStatus;
  created: string;
  /** lama proses dalam menit */
  took?: number | null;
  code?: ErrorCode | null;
  error?: string | null;
}

export interface LedgerEntry {
  at: string;
  note: string;
  amount: number;
  balance: number;
}

export interface Account {
  user: User;
  balance: number;
  jobs: Job[];
  ledger: LedgerEntry[];
}

export type PackId = "hemat" | "reguler" | "pro";
export type PayMethod = "qris" | "gopay" | "va";

export interface Pack {
  id: PackId;
  name: string;
  credits: number;
  price: number;
  /** virtual account hanya untuk paket besar (biaya VA tetap Rp4.000) */
  va: boolean;
}

/** [mulai, selesai, teks, pembicara?] dalam detik; pembicara mulai dari 1 */
export type Segment = readonly [number, number, string, number?];

export interface AsrModel {
  id: string;
  name: string;
  /** persepuluhan kredit per menit: 10 = 1 kredit/menit */
  tenths: number;
  blurb: string;
}

export interface AppConfig {
  models: AsrModel[];
  defaultModel: string;
  diarizeTenths: number;
  speakers: { min: number; max: number };
  payment: { mode: "midtrans" | "simulasi"; clientKey: string; snapJs: string };
}
