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
  /** kredit terpakai; null bila belum dipotong */
  credits: number | null;
  status: JobStatus;
  created: string;
  /** lama proses dalam menit */
  took?: number;
  code?: ErrorCode;
  error?: string;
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

/** [mulai, selesai, teks] dalam detik */
export type Segment = readonly [number, number, string];
