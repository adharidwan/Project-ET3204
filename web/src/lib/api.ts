/* Lapisan data untuk halaman: semua panggilan ke service `api` (ARCHITECTURE §9).
   Satu domain dengan api (saat dev lewat proxy Vite), jadi cookie sesi ikut otomatis. */

import { useEffect, useState, useSyncExternalStore } from "react";
import type { Account, AppConfig, Job, Lang, Pack, PackId, PayMethod, Segment } from "./types";

/* ---------- konstanta (sama dengan shared/pricing.py; nilai asli dibaca dari GET /api/config) ---------- */

export const PACKS: Record<PackId, Pack> = {
  hemat: { id: "hemat", name: "Hemat", credits: 60, price: 10_000, va: false },
  reguler: { id: "reguler", name: "Reguler", credits: 300, price: 40_000, va: true },
  pro: { id: "pro", name: "Pro", credits: 1_000, price: 120_000, va: true },
};

export const SIGNUP_BONUS = 15;
export const MAX_MB = 500;
export const MAX_SECONDS = 60 * 60;
export const EXTENSIONS = ["mp3", "wav", "m4a", "aac", "ogg", "flac", "mp4", "mov", "mkv", "webm"] as const;

const FALLBACK_CONFIG: AppConfig = {
  models: [
    { id: "cepat", name: "Cepat", tenths: 5, blurb: "Hasil paling cepat. Cocok untuk catatan kasar." },
    { id: "standar", name: "Standar", tenths: 10, blurb: "Seimbang antara akurasi dan waktu. Pilihan bawaan." },
    { id: "akurat", name: "Akurat", tenths: 20, blurb: "Paling teliti untuk istilah dan nama. Proses lebih lama." },
  ],
  defaultModel: "standar",
  diarizeTenths: 5,
  speakers: { min: 2, max: 6 },
  payment: { mode: "simulasi", clientKey: "", snapJs: "" },
};

/** transkrip contoh untuk demo di landing page */
export const SAMPLE_SEGMENTS: readonly Segment[] = [
  [1, 5, "Selamat pagi semuanya, terima kasih sudah hadir tepat waktu."],
  [5, 11, "Hari ini kita membahas komputasi awan dan kenapa sebuah layanan bisa membesar sendiri."],
  [11, 16, "Bayangkan seratus orang mengunggah rekaman pada menit yang sama."],
  [16, 23, "Kita tidak menyiapkan server dari awal, mesin baru dinyalakan saat antrean mulai terisi."],
  [23, 28, "Begitu antrean kosong, mesin dimatikan lagi dan biayanya ikut berhenti."],
];

/* ---------- HTTP ---------- */

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function call<T>(method: string, url: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      credentials: "same-origin",
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError("Tidak bisa terhubung ke server. Periksa koneksi lalu coba lagi.", 0);
  }
  if (res.status === 401 && !url.startsWith("/api/auth/")) setState({ status: "anon", account: EMPTY });
  if (!res.ok) {
    let msg = `Terjadi kesalahan (${res.status}).`;
    try {
      const data = await res.json();
      if (typeof data.detail === "string") msg = data.detail;
      else if (Array.isArray(data.detail)) msg = "Isian belum benar.";
    } catch {
      /* bukan JSON */
    }
    throw new ApiError(msg, res.status);
  }
  return (await res.json()) as T;
}

/* ---------- status sesi + data akun untuk React ---------- */

type SessionStatus = "loading" | "ready" | "anon";
interface State {
  status: SessionStatus;
  account: Account;
}

const EMPTY: Account = { user: { name: "", email: "" }, balance: 0, jobs: [], ledger: [] };
let state: State = { status: "loading", account: EMPTY };
let config: AppConfig = FALLBACK_CONFIG;
const listeners = new Set<() => void>();

function setState(next: State): void {
  state = next;
  listeners.forEach((fn) => fn());
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** data akun yang selalu terbaru; komponen ikut diperbarui saat saldo/job berubah */
export function useAccount(): Account {
  return useSyncExternalStore(subscribe, () => state.account);
}

export function useSession(): SessionStatus {
  return useSyncExternalStore(subscribe, () => state.status);
}

export function useConfig(): AppConfig {
  return useSyncExternalStore(subscribe, () => config);
}

let configLoaded = false;
async function loadConfig(): Promise<void> {
  if (configLoaded) return;
  try {
    config = await call<AppConfig>("GET", "/api/config");
    configLoaded = true;
    listeners.forEach((fn) => fn());
  } catch {
    /* tetap pakai nilai bawaan */
  }
}

/** muat ulang saldo, daftar job, dan riwayat kredit */
export async function refresh(): Promise<void> {
  void loadConfig();
  try {
    const [me, jobs, ledger] = await Promise.all([
      call<{ user: Account["user"]; balance: number }>("GET", "/api/me"),
      call<Job[]>("GET", "/api/jobs"),
      call<Account["ledger"]>("GET", "/api/credits/transactions"),
    ]);
    setState({ status: "ready", account: { user: me.user, balance: me.balance, jobs, ledger } });
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) setState({ status: "anon", account: EMPTY });
    else throw e;
  }
}

/* ---------- akun ---------- */

/** POST /api/auth/register */
export async function register(name: string, email: string, password: string): Promise<void> {
  await call("POST", "/api/auth/register", { name, email, password });
  await refresh();
}

/** POST /api/auth/login */
export async function login(email: string, password: string): Promise<void> {
  await call("POST", "/api/auth/login", { email, password });
  await refresh();
}

/** POST /api/auth/logout */
export async function logout(): Promise<void> {
  await call("POST", "/api/auth/logout");
  setState({ status: "anon", account: EMPTY });
}

/* ---------- job ---------- */

export interface NewJob {
  file: File;
  duration: number | null;
  lang: Lang;
  model: string;
  diarize: boolean;
  /** null = jumlah pembicara ditebak otomatis */
  speakers: number | null;
}

function putBlob(url: string, file: File, onProgress: (pct: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("x-ms-blob-type", "BlockBlob");
    if (file.type) xhr.setRequestHeader("Content-Type", file.type);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress((e.loaded / e.total) * 100);
    xhr.onload = () =>
      xhr.status < 300 ? resolve() : reject(new ApiError(`Unggahan ditolak penyimpanan (${xhr.status}).`, xhr.status));
    xhr.onerror = () => reject(new ApiError("Unggahan terputus. Periksa koneksi lalu coba lagi.", 0));
    xhr.send(file);
  });
}

/** POST /api/jobs → unggah langsung ke Blob lewat URL SAS → POST /api/jobs/{id}/submit */
export async function createJob(input: NewJob, onProgress: (pct: number) => void): Promise<Job> {
  const { job, upload_url } = await call<{ job: Job; upload_url: string }>("POST", "/api/jobs", {
    filename: input.file.name,
    size_bytes: input.file.size,
    content_type: input.file.type,
    language: input.lang,
    model: input.model,
    diarize: input.diarize,
    speakers: input.diarize ? input.speakers : null,
    estimated_duration_sec: input.duration,
  });
  await putBlob(upload_url, input.file, onProgress);
  onProgress(100);
  const queued = await call<Job>("POST", `/api/jobs/${job.id}/submit`);
  void refresh();
  return queued;
}

const FINAL = new Set(["completed", "failed"]);

/** GET /api/jobs/{id} tiap 5 detik sampai selesai/gagal. undefined = sedang dimuat, null = tidak ada */
export function useJob(id: string): Job | null | undefined {
  const [job, setJob] = useState<Job | null | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    let timer = 0;
    let last = "";
    const tick = async () => {
      try {
        const j = await call<Job>("GET", `/api/jobs/${id}`);
        if (!alive) return;
        setJob(j);
        if (last && last !== j.status) void refresh(); // saldo berubah saat kredit dipotong
        last = j.status;
        if (!FINAL.has(j.status)) timer = window.setTimeout(tick, 5000);
      } catch (e) {
        if (!alive) return;
        if (e instanceof ApiError && e.status === 404) setJob(null);
        else timer = window.setTimeout(tick, 5000);
      }
    };
    void tick();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [id]);
  return job;
}

export interface Transcript {
  speakers: number;
  segments: readonly Segment[];
}

/** GET /api/jobs/{id}/transcript */
export function fetchTranscript(id: string): Promise<Transcript> {
  return call<Transcript>("GET", `/api/jobs/${id}/transcript`);
}

/** GET /api/jobs/{id}/download?format=… (dipakai langsung sebagai href) */
export const downloadUrl = (id: string, format: "txt" | "srt" | "vtt") => `/api/jobs/${id}/download?format=${format}`;

/** DELETE /api/jobs/{id} */
export async function deleteJob(id: string): Promise<void> {
  await call("DELETE", `/api/jobs/${id}`);
  await refresh();
}

/* ---------- kredit ---------- */

interface SnapCallbacks {
  onSuccess: () => void;
  onPending: () => void;
  onError: () => void;
  onClose: () => void;
}
declare global {
  interface Window {
    snap?: { pay: (token: string, cb: SnapCallbacks) => void };
  }
}

function loadSnap(src: string, clientKey: string): Promise<void> {
  if (window.snap) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = src;
    s.dataset.clientKey = clientKey;
    s.onload = () => resolve();
    s.onerror = () => reject(new ApiError("Halaman pembayaran Midtrans tidak bisa dimuat.", 0));
    document.head.appendChild(s);
  });
}

/** POST /api/credits/orders → (mode midtrans) popup Snap → GET /api/credits/orders/{id}.
    Mengembalikan saldo baru. Mode simulasi: order langsung lunas tanpa popup. */
export async function buyPack(id: PackId, method: PayMethod): Promise<number> {
  const order = await call<{ order_id: string; mode: string; status: string; snap_token?: string; balance: number }>(
    "POST",
    "/api/credits/orders",
    { package: id, method },
  );
  if (order.mode === "midtrans" && order.snap_token) {
    await loadSnap(config.payment.snapJs, config.payment.clientKey);
    await new Promise<void>((resolve) => {
      window.snap!.pay(order.snap_token!, { onSuccess: resolve, onPending: resolve, onError: resolve, onClose: resolve });
    });
    const res = await call<{ status: string; balance: number }>("GET", `/api/credits/orders/${order.order_id}`);
    await refresh();
    if (res.status !== "paid") throw new ApiError("Pembayaran belum selesai. Saldo belum bertambah.", 402);
    return res.balance;
  }
  await refresh();
  return order.balance;
}
