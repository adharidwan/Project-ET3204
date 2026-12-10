import { useEffect, useMemo, useRef } from "react";
import { IsoSvg, render } from "./IsoSvg";
import {
  HERO_MACHINE_AT,
  HERO_PATH,
  HERO_PATH_LENGTH,
  BELT_Z,
  heroProjector,
  heroScene,
  packetNodes,
  pointAt,
  visibility,
  type StationKey,
} from "./scenes";
import { usePrefersReducedMotion } from "../lib/hooks";

const PACKETS = 6;
const SPEED = 1.4; // satuan dunia per detik

interface Props {
  lit: StationKey | null;
}

/** Pemandangan hero: stasiun statis + paket yang digerakkan langsung lewat ref (tanpa render ulang tiap frame). */
export function HeroScene({ lit }: Props) {
  const scene = useMemo(() => heroScene({ lit }), [lit]);
  const parts = useMemo(packetNodes, []);
  const refs = useRef<(SVGGElement | null)[]>([]);
  const wrap = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const reduced = usePrefersReducedMotion();

  /* gerak paket di ban berjalan */
  useEffect(() => {
    const place = (time: number) => {
      refs.current.forEach((g, k) => {
        if (!g) return;
        const s = (time * SPEED + k * (HERO_PATH_LENGTH / PACKETS)) % HERO_PATH_LENGTH;
        const [x, y] = pointAt(HERO_PATH, s);
        const [sx, sy] = heroProjector.p(x, y, BELT_Z, false);
        g.setAttribute("transform", `translate(${sx.toFixed(2)},${sy.toFixed(2)})`);
        g.setAttribute("opacity", visibility(x, y).toFixed(2));
        const done = s > HERO_MACHINE_AT;
        (g.children[0] as SVGGElement).style.display = done ? "none" : "";
        (g.children[1] as SVGGElement).style.display = done ? "" : "none";
      });
    };
    if (reduced) {
      place(2.2);
      return;
    }
    let frame = 0;
    let start: number | undefined;
    let visible = true;
    const tick = (t: number) => {
      start ??= t;
      place((t - start) / 1000);
      if (visible) frame = requestAnimationFrame(tick);
    };
    /* berhenti menggambar saat tidak terlihat */
    const io = new IntersectionObserver(([entry]) => {
      const was = visible;
      visible = entry?.isIntersecting ?? false;
      if (visible && !was) frame = requestAnimationFrame(tick);
    });
    if (wrap.current) io.observe(wrap.current);
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      io.disconnect();
    };
  }, [reduced]);

  /* sedikit kemiringan 3D mengikuti kursor */
  useEffect(() => {
    const el = wrap.current;
    if (!el || reduced || !window.matchMedia("(pointer: fine)").matches) return;
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const dx = (e.clientX - r.left) / r.width - 0.5;
      const dy = (e.clientY - r.top) / r.height - 0.5;
      if (stage.current) stage.current.style.transform = `rotateX(${(-dy * 5).toFixed(2)}deg) rotateY(${(dx * 7).toFixed(2)}deg)`;
    };
    const leave = () => {
      if (stage.current) stage.current.style.transform = "";
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    return () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", leave);
    };
  }, [reduced]);

  const packets = Array.from({ length: PACKETS }, (_, k) => (
    <g
      key={k}
      className="packet"
      ref={(el) => {
        refs.current[k] = el;
      }}
    >
      <g>{parts.audio.map((n, i) => render(n, i))}</g>
      <g>{parts.paper.map((n, i) => render(n, i))}</g>
    </g>
  ));

  return (
    <div className="scene" ref={wrap}>
      <div className="scene-stage" ref={stage}>
        <IsoSvg
          scene={scene}
          slots={{ packets }}
          label="Ilustrasi alur: rekaman diunggah dari ponsel, menunggu di antrean, diproses mesin, lalu keluar sebagai lembar transkrip."
        />
      </div>
    </div>
  );
}
