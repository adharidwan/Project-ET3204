import { createElement, useId, type CSSProperties, type ReactNode } from "react";
import type { IsoNode, IsoScene } from "./engine";

interface Props {
  scene: IsoScene;
  className?: string;
  label?: string;
  /** isi untuk titik sisip yang dibuat dengan iso.slot(nama) */
  slots?: Record<string, ReactNode>;
  preserveAspectRatio?: string;
}

export function render(node: IsoNode, key: number, slots?: Record<string, ReactNode>): ReactNode {
  const children = node.slot
    ? slots?.[node.slot]
    : node.text ?? node.children?.map((c, k) => render(c, k, slots));
  return createElement(node.tag, { key, ...node.attrs }, children);
}

/** Menggambar pohon dari Iso. Pola arsir punya id unik per svg (lewat variabel --hatch). */
export function IsoSvg({ scene, className, label, slots, preserveAspectRatio }: Props) {
  const id = `hatch${useId().replace(/:/g, "")}`;
  const style = { "--hatch": `url(#${id})` } as CSSProperties;
  return (
    <svg
      className={className}
      viewBox={scene.viewBox}
      preserveAspectRatio={preserveAspectRatio}
      style={style}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <defs>
        <pattern id={id} width={5} height={5} patternUnits="userSpaceOnUse" patternTransform="rotate(30)">
          <rect width={5} height={5} fill="#f4f5f8" />
          <line x1={0} y1={0} x2={0} y2={5} stroke="#b9bfcd" strokeWidth={1} />
        </pattern>
      </defs>
      {scene.nodes.map((n, k) => render(n, k, slots))}
    </svg>
  );
}
