import type { JobStatus, Lang, Segment } from "./types";

export const LANG: Record<Lang, string> = { id: "Indonesia", en: "Inggris" };

export const STATUS: Record<JobStatus, { label: string; tone: "ok" | "err" | "wait" | "run" }> = {
  awaiting_upload: { label: "Mengunggah", tone: "run" },
  queued: { label: "Dalam antrean", tone: "wait" },
  processing: { label: "Sedang diproses", tone: "run" },
  completed: { label: "Selesai", tone: "ok" },
  failed: { label: "Gagal", tone: "err" },
};

/** 750 → "12:30", 5050 → "1:24:10" */
export function duration(sec: number | null | undefined): string {
  if (sec == null) return "—";
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  const mm = h ? String(m).padStart(2, "0") : String(m);
  return `${h ? `${h}:` : ""}${mm}:${String(s).padStart(2, "0")}`;
}

/** menit × tarif, dibulatkan ke atas, minimal 1. tenths = persepuluhan kredit per menit
    (sama dengan shared/pricing.py: standar 10 → 12:30 = 13 kredit) */
export function creditsFor(sec: number, tenths = 10): number {
  const cs = Math.max(0, Math.round(sec * 100));
  return Math.max(1, Math.ceil((cs * tenths) / 60_000));
}

/** 15 → "1,5" kredit per menit */
export const rate = (tenths: number) => (tenths / 10).toLocaleString("id-ID");

export const speaker = (n: number) => `Pembicara ${n}`;

/** 65 → "00:01:05" */
export function clock(sec: number): string {
  const h = String(Math.floor(sec / 3600)).padStart(2, "0");
  const m = String(Math.floor((sec % 3600) / 60)).padStart(2, "0");
  const s = String(Math.floor(sec % 60)).padStart(2, "0");
  return `${h}:${m}:${s}`;
}

export const date = (iso: string) => new Date(iso).toLocaleDateString("id-ID", { day: "numeric", month: "short" });
export const time = (iso: string) => new Date(iso).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
export const rupiah = (n: number) => `Rp${n.toLocaleString("id-ID")}`;
export const num = (n: number) => n.toLocaleString("id-ID");

export const toTxt = (segs: readonly Segment[]) => segs.map(([, , t]) => t).join("\n");

export const toSrt = (segs: readonly Segment[]) =>
  segs.map(([s, e, t], k) => `${k + 1}\n${clock(s)},000 --> ${clock(e)},000\n${t}\n`).join("\n");

export const toVtt = (segs: readonly Segment[]) =>
  `WEBVTT\n\n${segs.map(([s, e, t]) => `${clock(s)}.000 --> ${clock(e)}.000\n${t}\n`).join("\n")}`;
