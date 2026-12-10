/* Lapisan data untuk halaman.

   SEMENTARA: backend belum ada, jadi semua fungsi di sini memakai data contoh di localStorage
   dan meniru jeda jaringan. Saat service `api` siap, ganti isi tiap fungsi dengan fetch ke
   endpoint yang tertulis di komentarnya (ARCHITECTURE §9). Tanda tangan fungsinya tetap,
   jadi halaman tidak perlu diubah. */

import { useSyncExternalStore } from "react";
import { creditsFor } from "./format";
import type { Account, Job, Lang, Pack, PackId, PayMethod, Segment } from "./types";

const KEY = "tf-demo";

export const PACKS: Record<PackId, Pack> = {
  hemat: { id: "hemat", name: "Hemat", credits: 60, price: 10_000, va: false },
  reguler: { id: "reguler", name: "Reguler", credits: 300, price: 40_000, va: true },
  pro: { id: "pro", name: "Pro", credits: 1_000, price: 120_000, va: true },
};

export const SIGNUP_BONUS = 15;
export const MAX_MB = 500;
export const MAX_SECONDS = 60 * 60;
export const EXTENSIONS = ["mp3", "wav", "m4a", "aac", "ogg", "flac", "mp4", "mov", "mkv", "webm"] as const;

const SEED: Account = {
  user: { name: "Adhimas", email: "adhimas@contoh.id" },
  balance: 2,
  jobs: [
    {
      id: "j-kuliah",
      file: "kuliah-komputasi-awan.m4a",
      sizeMb: 18.2,
      duration: 750,
      lang: "id",
      credits: 13,
      status: "completed",
      created: "2026-12-10T08:12:00",
      took: 7,
    },
    {
      id: "j-rapat",
      file: "rapat-tim-mingguan.mp4",
      sizeMb: 142,
      duration: 1810,
      lang: "id",
      credits: null,
      status: "queued",
      created: "2026-12-10T09:40:00",
    },
    {
      id: "j-wawancara",
      file: "wawancara-narasumber.mkv",
      sizeMb: 410,
      duration: 5050,
      lang: "en",
      credits: 0,
      status: "failed",
      code: "TOO_LONG",
      error: "Durasi maksimal 60 menit, rekaman ini 1:24:10. Kredit tidak dipotong.",
      created: "2026-12-09T15:05:00",
    },
  ],
  ledger: [
    { at: "2026-12-10T08:13:00", note: "Transkripsi kuliah-komputasi-awan.m4a", amount: -13, balance: 2 },
    { at: "2026-12-10T08:01:00", note: "Bonus pendaftaran", amount: 15, balance: 15 },
  ],
};

/** transkrip contoh untuk setiap job yang selesai */
export const SAMPLE_SEGMENTS: readonly Segment[] = [
  [1, 5, "Selamat pagi semuanya, terima kasih sudah hadir tepat waktu."],
  [5, 11, "Hari ini kita membahas komputasi awan dan kenapa sebuah layanan bisa membesar sendiri."],
  [11, 16, "Bayangkan seratus orang mengunggah rekaman pada menit yang sama."],
  [16, 23, "Kita tidak menyiapkan server dari awal, mesin baru dinyalakan saat antrean mulai terisi."],
  [23, 28, "Begitu antrean kosong, mesin dimatikan lagi dan biayanya ikut berhenti."],
  [28, 35, "Pola ini disebut skala otomatis, dan di Azure salah satu caranya memakai KEDA."],
  [35, 41, "KEDA melihat panjang antrean, lalu memutuskan berapa banyak pekerja yang dijalankan."],
  [41, 48, "Jadi biaya mengikuti pemakaian, bukan mengikuti kapasitas yang kita siapkan di awal."],
  [48, 54, "Minggu depan kita coba langsung dengan Container Apps, siapkan akun Azure kalian."],
];

/* ---------- penyimpanan contoh + langganan untuk React ---------- */

let cache: Account | null = null;
const listeners = new Set<() => void>();

function read(): Account {
  if (cache) return cache;
  try {
    const raw = localStorage.getItem(KEY);
    cache = raw ? (JSON.parse(raw) as Account) : structuredClone(SEED);
  } catch {
    cache = structuredClone(SEED);
  }
  return cache;
}

function write(next: Account): void {
  cache = next;
  localStorage.setItem(KEY, JSON.stringify(next));
  listeners.forEach((fn) => fn());
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** data akun yang selalu terbaru; komponen ikut diperbarui saat saldo/job berubah */
export function useAccount(): Account {
  return useSyncExternalStore(subscribe, read);
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/* ---------- akun ---------- */

export class ApiError extends Error {}

/** POST /api/auth/register */
export async function register(name: string, email: string, _password: string): Promise<void> {
  await wait(300);
  write({
    user: { name, email },
    balance: SIGNUP_BONUS,
    jobs: [],
    ledger: [{ at: new Date().toISOString(), note: "Bonus pendaftaran", amount: SIGNUP_BONUS, balance: SIGNUP_BONUS }],
  });
}

/** POST /api/auth/login */
export async function login(_email: string, _password: string): Promise<void> {
  await wait(300);
  if (!localStorage.getItem(KEY)) write(structuredClone(SEED));
}

/** POST /api/auth/logout */
export async function logout(): Promise<void> {
  await wait(100);
}

/* ---------- job ---------- */

/** POST /api/jobs → unggah ke URL SAS → POST /api/jobs/{id}/submit.
    onProgress menerima 0–100 selama unggahan. */
export async function createJob(
  input: { file: File; sizeMb: number; duration: number | null; lang: Lang },
  onProgress: (pct: number) => void,
): Promise<Job> {
  for (let pct = 0; pct < 100; pct += 7 + Math.random() * 9) {
    onProgress(pct);
    await wait(160);
  }
  onProgress(100);
  const job: Job = {
    id: `j-${Date.now().toString(36)}`,
    file: input.file.name,
    sizeMb: +input.sizeMb.toFixed(1),
    duration: input.duration ? Math.round(input.duration) : 600,
    lang: input.lang,
    credits: null,
    status: "queued",
    created: new Date().toISOString(),
  };
  const acc = read();
  write({ ...acc, jobs: [...acc.jobs, job] });
  return job;
}

/** Meniru kerja worker: antre → diproses (kredit dipotong) → selesai, atau gagal bila saldo kurang.
    Di versi sungguhan halaman cukup memanggil GET /api/jobs/{id} tiap 5 detik. */
export function simulateWorker(id: string): () => void {
  const timers: number[] = [];
  const update = (patch: Partial<Job>, charge = 0) => {
    const acc = read();
    const jobs = acc.jobs.map((j) => (j.id === id ? { ...j, ...patch } : j));
    const job = jobs.find((j) => j.id === id)!;
    const balance = acc.balance - charge;
    const ledger = charge
      ? [{ at: new Date().toISOString(), note: `Transkripsi ${job.file}`, amount: -charge, balance }, ...acc.ledger]
      : acc.ledger;
    write({ ...acc, jobs, balance, ledger });
  };
  const step = () => {
    const job = read().jobs.find((j) => j.id === id);
    if (!job) return;
    if (job.status === "queued") {
      const cost = creditsFor(job.duration ?? 60);
      const { balance } = read();
      if (balance < cost) {
        update({
          status: "failed",
          code: "INSUFFICIENT_CREDIT",
          credits: 0,
          error: `Kredit tidak cukup: butuh ${cost}, saldo ${balance}. Kredit tidak dipotong.`,
        });
        return;
      }
      update({ status: "processing", credits: cost }, cost);
      timers.push(window.setTimeout(step, 6000));
    } else if (job.status === "processing") {
      update({ status: "completed", took: Math.max(1, Math.round(((job.duration ?? 60) / 60) * 0.6)) });
    }
  };
  const job = read().jobs.find((j) => j.id === id);
  if (job?.status === "queued") timers.push(window.setTimeout(step, 3500));
  if (job?.status === "processing") timers.push(window.setTimeout(step, 5000));
  return () => timers.forEach(clearTimeout);
}

/** GET /api/jobs/{id}/transcript */
export function transcriptOf(_id: string): readonly Segment[] {
  return SAMPLE_SEGMENTS;
}

/* ---------- kredit ---------- */

/** POST /api/credits/orders → snap.pay(token) → GET /api/credits/orders/{id}.
    Di sini popup Snap ditiru dan pembayaran langsung dianggap lunas. */
export async function buyPack(id: PackId, _method: PayMethod): Promise<number> {
  await wait(1400);
  const pack = PACKS[id];
  const acc = read();
  const balance = acc.balance + pack.credits;
  write({
    ...acc,
    balance,
    ledger: [{ at: new Date().toISOString(), note: `Beli paket ${pack.name}`, amount: pack.credits, balance }, ...acc.ledger],
  });
  return balance;
}
