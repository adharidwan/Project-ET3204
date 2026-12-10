import { useEffect, useRef, useState } from "react";
import { usePrefersReducedMotion } from "../../lib/hooks";
import { Bars } from "./icons";

/* "~" diganti pil gelombang suara; kata kunci diberi latar saat sudah terbaca */
const TOKENS =
  "Rekaman kuliah satu jam. Unggah, lalu tutup laptopnya. Saat kamu kembali, ~ setiap kalimat sudah tertulis, lengkap dengan menit dan detiknya.".split(
    " ",
  );
const KEYS = new Set([6, 15]); // "tutup", "tertulis,"

/** teks besar yang menebal mengikuti gulir, seperti transkrip yang sedang ditulis */
export function ReadAlong() {
  const ref = useRef<HTMLParagraphElement>(null);
  const reduced = usePrefersReducedMotion();
  const [shown, setShown] = useState(0);

  useEffect(() => {
    if (reduced) {
      setShown(TOKENS.length);
      return;
    }
    let frame = 0;
    const update = () => {
      frame = 0;
      const el = ref.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const vh = window.innerHeight;
      const p = (vh * 0.85 - r.top) / (r.height + vh * 0.35);
      setShown(Math.round(Math.min(1, Math.max(0, p)) * TOKENS.length));
    };
    const on = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", on, { passive: true });
    window.addEventListener("resize", on);
    return () => {
      window.removeEventListener("scroll", on);
      window.removeEventListener("resize", on);
      cancelAnimationFrame(frame);
    };
  }, [reduced]);

  return (
    <p className="read" ref={ref}>
      {TOKENS.map((t, k) => {
        const cls = `rw${k < shown ? " is-on" : ""}${KEYS.has(k) ? " is-key" : ""}`;
        return t === "~" ? (
          <span key={k} className={`${cls} rw-wave`}>
            <Bars n={14} />
          </span>
        ) : (
          <span key={k} className={cls}>
            {t}{" "}
          </span>
        );
      })}
    </p>
  );
}
