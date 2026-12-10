/* Mesin gambar isometrik kecil, tanpa library.
   Koordinat dunia (x, y, z) diproyeksikan ke layar:
     sx = (x - y) * cos30 * u
     sy = (x + y) * sin30 * u - z * u
   Sumbu x ke kanan-bawah, y ke kiri-bawah, z ke atas.
   Builder ini murni: hasilnya pohon IsoNode yang digambar oleh <IsoSvg>. */

const COS30 = Math.cos(Math.PI / 6);

export type Vec3 = readonly [number, number, number];
export type Vec2 = readonly [number, number];

export type IsoAttrs = Record<string, string | number | undefined>;

export interface IsoNode {
  tag: "g" | "polygon" | "polyline" | "ellipse" | "circle" | "line" | "rect" | "text";
  attrs: IsoAttrs;
  children?: IsoNode[];
  text?: string;
  /** titik sisip untuk elemen hidup (mis. paket yang bergerak) */
  slot?: string;
}

export interface IsoScene {
  nodes: IsoNode[];
  viewBox: string;
}

export interface BoxStyle {
  top?: string;
  left?: string;
  right?: string;
  className?: string;
}

export interface FitPad {
  top?: number;
  right?: number;
  bottom?: number;
  left?: number;
}

export class Iso {
  readonly u: number;
  readonly pad: number;
  min: [number, number] = [Infinity, Infinity];
  max: [number, number] = [-Infinity, -Infinity];
  private stack: IsoNode[][];
  readonly nodes: IsoNode[] = [];

  constructor({ u = 24, pad = 16 }: { u?: number; pad?: number } = {}) {
    this.u = u;
    this.pad = pad;
    this.stack = [this.nodes];
  }

  /** proyeksi satu titik; track=false untuk titik yang tidak ikut menentukan viewBox */
  p(x: number, y: number, z = 0, track = true): Vec2 {
    const sx = (x - y) * COS30 * this.u;
    const sy = (x + y) * 0.5 * this.u - z * this.u;
    if (track) {
      this.min = [Math.min(this.min[0], sx), Math.min(this.min[1], sy)];
      this.max = [Math.max(this.max[0], sx), Math.max(this.max[1], sy)];
    }
    return [sx, sy];
  }

  private pts(list: readonly Vec3[]): string {
    return list.map(([x, y, z]) => this.p(x, y, z).map((n) => n.toFixed(2)).join(",")).join(" ");
  }

  private push(node: IsoNode): IsoNode {
    this.stack[this.stack.length - 1]!.push(node);
    return node;
  }

  /** semua yang digambar di dalam fn masuk ke satu <g> */
  group(className: string | undefined, fn: () => void, attrs: IsoAttrs = {}): IsoNode {
    const node: IsoNode = { tag: "g", attrs: { className, ...attrs }, children: [] };
    this.push(node);
    this.stack.push(node.children!);
    try {
      fn();
    } finally {
      this.stack.pop();
    }
    return node;
  }

  slot(name: string, className?: string): void {
    this.push({ tag: "g", attrs: { className }, slot: name });
  }

  raw(node: IsoNode): void {
    this.push(node);
  }

  poly(list: readonly Vec3[], className: string, attrs: IsoAttrs = {}): void {
    this.push({ tag: "polygon", attrs: { points: this.pts(list), className, ...attrs } });
  }

  line(list: readonly Vec3[], className = "iso-detail", attrs: IsoAttrs = {}): void {
    this.push({ tag: "polyline", attrs: { points: this.pts(list), className, ...attrs } });
  }

  dot(x: number, y: number, z: number, r: number, className: string, ry?: number): void {
    const [cx, cy] = this.p(x, y, z);
    this.push(
      ry === undefined
        ? { tag: "circle", attrs: { cx, cy, r, className } }
        : { tag: "ellipse", attrs: { cx, cy, rx: r, ry, className } },
    );
  }

  /** balok: sisi kiri (menghadap +y), sisi kanan (menghadap +x), lalu tutup */
  box(x: number, y: number, z: number, w: number, d: number, h: number, style: BoxStyle = {}): void {
    this.group(style.className, () => {
      this.poly(
        [
          [x, y + d, z],
          [x + w, y + d, z],
          [x + w, y + d, z + h],
          [x, y + d, z + h],
        ],
        `${style.left ?? "iso-left"} iso-edge`,
      );
      this.poly(
        [
          [x + w, y, z],
          [x + w, y + d, z],
          [x + w, y + d, z + h],
          [x + w, y, z + h],
        ],
        `${style.right ?? "iso-right"} iso-edge`,
      );
      this.poly(
        [
          [x, y, z + h],
          [x + w, y, z + h],
          [x + w, y + d, z + h],
          [x, y + d, z + h],
        ],
        `${style.top ?? "iso-top"} iso-edge`,
      );
    });
  }

  /** belah ketupat datar di lantai */
  tile(x: number, y: number, w: number, d: number, className = "iso-ground", z = 0): void {
    this.poly(
      [
        [x, y, z],
        [x + w, y, z],
        [x + w, y + d, z],
        [x, y + d, z],
      ],
      className,
    );
  }

  viewBox(extra: FitPad = {}): string {
    const { top = 0, right = 0, bottom = 0, left = 0 } = extra;
    const x = this.min[0] - this.pad - left;
    const y = this.min[1] - this.pad - top;
    const w = this.max[0] - this.min[0] + this.pad * 2 + left + right;
    const h = this.max[1] - this.min[1] + this.pad * 2 + top + bottom;
    return [x, y, w, h].map((n) => n.toFixed(1)).join(" ");
  }

  scene(extra?: FitPad): IsoScene {
    return { nodes: this.nodes, viewBox: this.viewBox(extra) };
  }
}
