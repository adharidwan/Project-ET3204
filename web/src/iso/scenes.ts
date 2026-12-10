/* Ilustrasi isometrik TranscribeFlow, sebagai builder murni (tanpa DOM).
   Hero: empat stasiun berderet (unggah → antre → diproses → unduh), dihubungkan ban berjalan.
   Paket rekaman (kubus kuning) berjalan di ban dan keluar dari mesin sebagai lembar transkrip. */

import { Iso, type IsoNode, type IsoScene, type Vec2 } from "./engine";

const GAP = 6; // jarak antarstasiun (satuan dunia)
const BASE = 0.4; // tinggi panggung stasiun
export const BELT_Z = 0.3;

export type StationKey = "unggah" | "antre" | "proses" | "unduh";

export const STATIONS: readonly { key: StationKey; label: string }[] = [
  { key: "unggah", label: "Unggah" },
  { key: "antre", label: "Antre" },
  { key: "proses", label: "Diproses" },
  { key: "unduh", label: "Unduh" },
];

const center = (i: number): Vec2 => [GAP * i, -GAP * i];

/* ---------- bagian yang dipakai ulang ---------- */

/** tumpukan kubus kredit: harga, saldo, paket */
function creditStack(iso: Iso, layers: number, cols: number): void {
  iso.tile(-0.6, -0.6, cols * 1.3 + 0.2, cols * 1.3 + 0.2);
  const per = cols * cols;
  for (let i = 0; i < layers * per; i++) {
    const layer = Math.floor(i / per);
    const k = i % per;
    iso.box((k % cols) * 1.3, Math.floor(k / cols) * 1.3, layer * 1.05, 1.1, 1.1, 1, {
      top: layer === layers - 1 ? "iso-fill-stabilo" : "iso-top",
    });
  }
}

/** lembar transkrip bertumpuk dengan baris teks di tutupnya */
function paperStack(iso: Iso, x: number, y: number, z: number, { sheets = 5, w = 2.4, d = 3 } = {}): void {
  iso.group("paper", () => {
    for (let i = 0; i < sheets; i++) iso.box(x + i * 0.04, y - i * 0.04, z + i * 0.16, w, d, 0.1);
    const zt = z + sheets * 0.16 - 0.06;
    const ox = x + (sheets - 1) * 0.04;
    const oy = y - (sheets - 1) * 0.04;
    [0.95, 0.7, 0.85, 0.55, 0.8, 0.6].forEach((len, r) => {
      const yy = oy + 0.45 + r * 0.42;
      if (yy > oy + d - 0.3) return;
      const x2 = ox + 0.3 + (w - 0.6) * len;
      if (r === 2) {
        iso.poly(
          [
            [ox + 0.25, yy - 0.12, zt],
            [x2 + 0.05, yy - 0.12, zt],
            [x2 + 0.05, yy + 0.12, zt],
            [ox + 0.25, yy + 0.12, zt],
          ],
          "iso-fill-stabilo",
        );
      }
      iso.line([
        [ox + 0.3, yy, zt],
        [x2, yy, zt],
      ]);
    });
  });
}

/** mesin transkripsi (worker): badan, kisi, lampu, cerobong */
function machine(
  iso: Iso,
  x: number,
  y: number,
  z: number,
  { w = 2.2, d = 2, h = 2, className = "" } = {},
): void {
  iso.group(`machine ${className}`.trim(), () => {
    iso.box(x, y, z, w, d, h);
    for (let i = 0; i < 4; i++) {
      const xx = x + 0.35 + i * ((w - 0.7) / 3);
      iso.line([
        [xx, y + d, z + 0.4],
        [xx, y + d, z + h - 0.5],
      ]);
    }
    iso.dot(x + w, y + d * 0.3, z + h * 0.62, iso.u * 0.2, "lamp iso-edge", iso.u * 0.24);
    for (const zz of [0.35, 0.5]) {
      iso.line([
        [x + w, y + d * 0.55, z + h * zz],
        [x + w, y + d * 0.85, z + h * zz],
      ]);
    }
    iso.box(x + w * 0.2, y + d * 0.2, z + h, w * 0.3, d * 0.3, h * 0.45);
  });
}

/* ---------- isi tiap stasiun hero; mengembalikan tinggi puncaknya ---------- */

function drawPhone(iso: Iso, cx: number, cy: number): number {
  iso.box(cx - 0.9, cy - 1.3, BASE, 1.6, 2.6, 0.3);
  const x1 = cx + 0.1;
  const z0 = BASE + 0.3;
  iso.box(cx - 0.3, cy - 1, z0, 0.4, 2, 3.2);
  iso.poly(
    [
      [x1, cy - 0.82, z0 + 0.3],
      [x1, cy + 0.82, z0 + 0.3],
      [x1, cy + 0.82, z0 + 2.9],
      [x1, cy - 0.82, z0 + 2.9],
    ],
    "iso-top iso-edge",
  );
  [0.5, 1.1, 0.7, 1.6, 2, 1.3, 0.8, 1.5, 0.6].forEach((h, k) => {
    const y = cy - 0.66 + k * 0.165;
    const zc = z0 + 1.6;
    iso.line(
      [
        [x1, y, zc - h / 2],
        [x1, y, zc + h / 2],
      ],
      "iso-detail",
      { strokeWidth: 2.2 },
    );
  });
  return z0 + 3.2;
}

function drawStorage(iso: Iso, cx: number, cy: number): number {
  let z = BASE;
  for (let k = 0; k < 4; k++) {
    iso.box(cx - 1.3, cy - 1.3, z, 2.6, 2.6, 0.45);
    iso.dot(cx + 1.3, cy + 0.8, z + 0.225, iso.u * 0.09, k === 3 ? "iso-fill-stabilo iso-edge" : "iso-fill-ink");
    z += 0.6;
  }
  for (let k = 0; k < 3; k++) {
    iso.box(cx - 1 + k * 0.75, cy - 0.3, z - 0.15, 0.6, 0.6, 0.5, { top: "iso-fill-stabilo" });
  }
  return z + 0.5;
}

function drawMachine(iso: Iso, cx: number, cy: number): number {
  machine(iso, cx - 1.2, cy - 1.1, BASE, { w: 2.4, d: 2.2, h: 2.1 });
  return BASE + 2.1 + 0.95;
}

function drawPapers(iso: Iso, cx: number, cy: number): number {
  paperStack(iso, cx - 1.2, cy - 1.5, BASE);
  return BASE + 1;
}

const DRAW = [drawPhone, drawStorage, drawMachine, drawPapers] as const;

function drawBelt(iso: Iso, i: number): void {
  const [cx, cy] = center(i);
  const faint = { strokeWidth: 0.8, opacity: 0.55 };
  /* kaki kedua (sejajar -y) ada di belakang, digambar duluan */
  iso.box(cx + 5.5, cy - 4, 0, 1, 3.5, BELT_Z);
  iso.box(cx + 2, cy - 0.5, 0, 4.5, 1, BELT_Z);
  for (let s = 0.5; s < 4.5; s += 0.5) {
    iso.line(
      [
        [cx + 2 + s, cy - 0.5, BELT_Z],
        [cx + 2 + s, cy + 0.5, BELT_Z],
      ],
      "iso-detail",
      faint,
    );
  }
  for (let s = 0.5; s < 3.5; s += 0.5) {
    iso.line(
      [
        [cx + 5.5, cy - 4 + s, BELT_Z],
        [cx + 6.5, cy - 4 + s, BELT_Z],
      ],
      "iso-detail",
      faint,
    );
  }
}

function pinNode(iso: Iso, i: number, label: string, zTop: number): IsoNode {
  const [cx, cy] = center(i);
  const [ax, ay] = iso.p(cx, cy, zTop);
  iso.p(cx, cy, zTop + 3.4); // ruang untuk label saat viewBox dihitung
  const lift = 34;
  const w = label.length * 7.4 + 38;
  const x = ax - w / 2;
  const y = ay - lift - 26;
  return {
    tag: "g",
    attrs: { className: "pin" },
    children: [
      { tag: "line", attrs: { x1: ax, y1: ay - 4, x2: ax, y2: ay - lift } },
      { tag: "rect", attrs: { x, y, width: w, height: 26, rx: 13 } },
      { tag: "circle", attrs: { cx: x + 13, cy: y + 13, r: 9, className: "pin-num" } },
      {
        tag: "text",
        attrs: { x: x + 13, y: y + 17, textAnchor: "middle", className: "pin-num-text" },
        text: String(i + 1),
      },
      { tag: "text", attrs: { x: x + 28, y: y + 17.5, fill: "#1b2233" }, text: label },
    ],
  };
}

/* ---------- hero ---------- */

export function heroScene({ lit = null, pins = true }: { lit?: StationKey | null; pins?: boolean } = {}): IsoScene {
  const iso = new Iso({ u: 26, pad: 12 });
  const tops: number[] = [];
  iso.group("ground", () => STATIONS.forEach((_, i) => iso.tile(...shift(center(i), -2.7), 5.4, 5.4)));
  iso.group("tiles", () => STATIONS.forEach((_, i) => iso.box(...shift(center(i), -2), 0, 4, 4, BASE)));
  iso.group("stations", () =>
    STATIONS.forEach((st, i) => {
      const [cx, cy] = center(i);
      iso.group(st.key === lit ? "station is-lit" : "station", () => tops.push(DRAW[i]!(iso, cx, cy)));
    }),
  );
  iso.group("belts", () => {
    for (let i = 0; i < STATIONS.length - 1; i++) drawBelt(iso, i);
  });
  iso.slot("packets", "packets");
  if (pins) {
    const nodes = STATIONS.map((st, i) => pinNode(iso, i, st.label, tops[i]!));
    iso.raw({ tag: "g", attrs: { className: "pins" }, children: nodes });
  }
  return iso.scene({ top: 8 });
}

function shift([x, y]: Vec2, by: number): [number, number] {
  return [x + by, y + by];
}

/** proyeksi untuk paket hero (harus sama dengan u di heroScene) */
export const heroProjector = new Iso({ u: 26, pad: 12 });

/** jalur paket: lewat pusat tiap stasiun, berbelok di sudut ban */
export const HERO_PATH: Vec2[] = STATIONS.flatMap((_, i): Vec2[] => {
  const [cx, cy] = center(i);
  return i < STATIONS.length - 1 ? [[cx, cy], [cx + GAP, cy]] : [[cx, cy]];
});
export const HERO_PATH_LENGTH = GAP * 2 * (STATIONS.length - 1);
/** posisi stasiun "Diproses" di sepanjang jalur: lewat sini kubus jadi kertas */
export const HERO_MACHINE_AT = GAP * 2 * 2;

export function pointAt(path: readonly Vec2[], s: number): Vec2 {
  for (let k = 0; k < path.length - 1; k++) {
    const [x0, y0] = path[k]!;
    const [x1, y1] = path[k + 1]!;
    const len = Math.abs(x1 - x0) + Math.abs(y1 - y0);
    if (s <= len) {
      const t = s / len;
      return [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t];
    }
    s -= len;
  }
  return path[path.length - 1]!;
}

/** paket hanya terlihat di ban; memudar saat masuk ke panggung stasiun */
export function visibility(x: number, y: number): number {
  let d = Infinity;
  STATIONS.forEach((_, i) => {
    const [cx, cy] = center(i);
    d = Math.min(d, Math.max(Math.abs(x - cx), Math.abs(y - cy)) - 2.1);
  });
  return Math.max(0, Math.min(1, d / 0.6));
}

export function packetNodes(): { audio: IsoNode[]; paper: IsoNode[] } {
  const a = new Iso({ u: 26 });
  a.box(-0.35, -0.35, 0, 0.7, 0.7, 0.6, { top: "iso-fill-stabilo" });
  const p = new Iso({ u: 26 });
  p.box(-0.45, -0.55, 0, 0.9, 1.1, 0.08);
  for (let r = 0; r < 3; r++) {
    p.line(
      [
        [-0.3, -0.3 + r * 0.25, 0.08],
        [0.25 - r * 0.12, -0.3 + r * 0.25, 0.08],
      ],
      "iso-detail",
      { strokeWidth: 0.9 },
    );
  }
  return { audio: a.nodes, paper: p.nodes };
}

/* ---------- simulasi skala: rekaman banyak, mesin menyala sendiri ---------- */

export const MAX_WORKERS = 5;

export function scaleScene(active: number, waiting: number): IsoScene {
  const iso = new Iso({ u: 22, pad: 10 });
  const step = 3.2;
  const padW = 4.6;
  const floorLen = padW + 0.6 + MAX_WORKERS * step + 0.4;
  const FLOOR = 0.6;

  iso.tile(-0.7, -2.6, floorLen + 1.4, 7.2);
  iso.box(0, -2, 0, floorLen, 6, FLOOR);

  /* landasan antrean; kubus depan yang pertama hilang */
  iso.group("pad", () => {
    iso.box(0.4, -1.6, FLOOR, padW - 0.4, padW - 0.4, 0.2);
    const cubes = Array.from({ length: 16 }, (_, k) => ({
      gx: 0.7 + (k % 4) * 0.98,
      gy: -1.3 + Math.floor(k / 4) * 0.98,
    }));
    const frontFirst = [...cubes].sort((a, b) => b.gx + b.gy - (a.gx + a.gy));
    const shown = new Set(frontFirst.slice(0, waiting));
    [...frontFirst].reverse().forEach((c) =>
      iso.box(c.gx, c.gy, FLOOR + 0.2, 0.74, 0.74, 0.66, {
        top: "iso-fill-stabilo",
        className: shown.has(c) ? undefined : "is-gone",
      }),
    );
  });

  for (let k = 0; k < MAX_WORKERS; k++) {
    const x = padW + 0.6 + k * step;
    iso.box(x, -1.5, FLOOR, 2.6, 2.4, 0.18);
    machine(iso, x + 0.3, -1.25, FLOOR + 0.18, { w: 2, d: 1.8, h: 1.9, className: k < active ? "" : "is-off" });
  }

  /* ban berjalan di depan mesin */
  iso.box(padW - 0.2, 1.4, FLOOR, floorLen - padW, 1, 0.22);
  for (let s = 0.5; s < floorLen - padW; s += 0.5) {
    iso.line(
      [
        [padW - 0.2 + s, 1.4, FLOOR + 0.22],
        [padW - 0.2 + s, 2.4, FLOOR + 0.22],
      ],
      "iso-detail",
      { strokeWidth: 0.8, opacity: 0.5 },
    );
  }
  iso.p(padW, -1.5, FLOOR + 4.2);
  return iso.scene({ top: 6 });
}

/* ---------- ilustrasi kecil ---------- */

/** beberapa tumpukan kredit dengan viewBox bersama, supaya tingginya bisa dibandingkan */
export function creditStacks(list: readonly { layers: number; cols: number }[]): IsoScene[] {
  const isos = list.map(({ layers, cols }) => {
    const iso = new Iso({ u: 13, pad: 6 });
    creditStack(iso, layers, cols);
    return iso;
  });
  const minX = Math.min(...isos.map((i) => i.min[0]));
  const minY = Math.min(...isos.map((i) => i.min[1]));
  const maxX = Math.max(...isos.map((i) => i.max[0]));
  const maxY = Math.max(...isos.map((i) => i.max[1]));
  const viewBox = `${minX - 6} ${minY - 6} ${maxX - minX + 12} ${maxY - minY + 12}`;
  return isos.map((i) => ({ nodes: i.nodes, viewBox }));
}

export function walletScene(balance: number): IsoScene {
  const iso = new Iso({ u: 14, pad: 6 });
  creditStack(iso, Math.max(1, Math.min(5, Math.ceil(balance / 60))), 2);
  return iso.scene();
}

export function dropScene(): IsoScene {
  const iso = new Iso({ u: 18, pad: 8 });
  iso.tile(-0.8, -0.8, 4.6, 4.6);
  iso.box(0, 0, 0, 3, 3, 1.6);
  iso.poly(
    [
      [0, 0, 1.6],
      [0, -1.2, 2.4],
      [3, -1.2, 2.4],
      [3, 0, 1.6],
    ],
    "iso-top iso-edge",
  );
  iso.poly(
    [
      [0, 0, 1.6],
      [-1.2, 0, 2.4],
      [-1.2, 3, 2.4],
      [0, 3, 1.6],
    ],
    "iso-top iso-edge",
  );
  iso.box(0.7, 0.6, 3.2, 1.6, 1.9, 0.12, { top: "iso-fill-stabilo" });
  [0.5, 0.9, 0.7].forEach((len, r) =>
    iso.line([
      [0.95, 1 + r * 0.45, 3.32],
      [0.95 + len * 1.1, 1 + r * 0.45, 3.32],
    ]),
  );
  return iso.scene();
}

/** panggung ringkas untuk masuk/daftar: ponsel → mesin → lembar transkrip */
export function authScene(): IsoScene {
  const iso = new Iso({ u: 30, pad: 12 });
  iso.tile(-0.8, -0.8, 9.6, 8.8);
  iso.box(0, 0, 0, 8, 7.2, BASE);
  drawPhone(iso, 1.5, 2);
  iso.box(2.5, 1.6, BASE, 2.7, 0.8, 0.2);
  iso.box(3.5, 1.65, BASE + 0.2, 0.7, 0.7, 0.6, { top: "iso-fill-stabilo" });
  machine(iso, 5.3, 0.7, BASE, { w: 2.2, d: 2.2, h: 2.1 });
  iso.box(6, 2.9, BASE, 0.8, 1.6, 0.2);
  paperStack(iso, 5, 4.6, BASE, { w: 2.6, d: 2.1, sheets: 4 });
  iso.p(1.5, 2, 5);
  return iso.scene();
}

export function waitingScene(): IsoScene {
  const iso = new Iso({ u: 20, pad: 10 });
  iso.tile(-2.6, -2.6, 5.2, 5.2);
  iso.box(-2, -2, 0, 4, 4, 0.3);
  machine(iso, -1.2, -1.1, 0.3, { w: 2.4, d: 2.2, h: 2 });
  iso.box(-0.35, 0.2, 2.3, 0.7, 0.7, 0.6, { top: "iso-fill-stabilo" });
  return iso.scene();
}

export function emptyScene(): IsoScene {
  const iso = new Iso({ u: 18, pad: 8 });
  iso.tile(-2.6, -2.6, 5.2, 5.2);
  iso.box(-2, -2, 0, 4, 4, 0.3);
  paperStack(iso, -1.2, -1.5, 0.3, { sheets: 2 });
  return iso.scene();
}
