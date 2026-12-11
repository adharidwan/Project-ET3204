import { useEffect, useState, type RefObject } from "react";

function useMedia(query: string): boolean {
  const [match, setMatch] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setMatch(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [query]);
  return match;
}

export const usePrefersReducedMotion = () => useMedia("(prefers-reduced-motion: reduce)");

/** true setelah halaman digulir sedikit; dipakai untuk garis bawah header */
export function useScrolled(offset = 8): boolean {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > offset);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, [offset]);
  return scrolled;
}

/**
 * Jam yang berputar 0..length detik, hanya berjalan saat elemen terlihat di layar.
 * Mengembalikan null kalau pengguna meminta gerak dikurangi, supaya pemanggil menampilkan keadaan diam.
 */
export function useLoopClock(length: number, ref: RefObject<Element | null>): number | null {
  const reduced = usePrefersReducedMotion();
  const [t, setT] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (reduced || !el) return;
    let frame = 0;
    let last = 0;
    let acc = 0;
    let visible = false;
    const tick = (now: number) => {
      if (last) acc = (acc + (now - last) / 1000) % length;
      last = now;
      setT(acc);
      frame = requestAnimationFrame(tick);
    };
    const io = new IntersectionObserver(([entry]) => {
      if (!entry || entry.isIntersecting === visible) return;
      visible = entry.isIntersecting;
      if (visible) {
        last = 0;
        frame = requestAnimationFrame(tick);
      } else cancelAnimationFrame(frame);
    });
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [length, reduced, ref]);
  return reduced ? null : t;
}
