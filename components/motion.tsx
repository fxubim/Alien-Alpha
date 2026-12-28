"use client";
import { useEffect, useLayoutEffect, useRef } from "react";
import { moving } from "@/lib/look";

const EASE = "cubic-bezier(.2,.8,.2,1)";
const still = () => !moving() || document.hidden;

/** Angka yang bergulir ke nilai barunya. */
export function Roll({ x, f }: { x: number; f: (x: number) => string }) {
  const el = useRef<HTMLSpanElement>(null), from = useRef(x);
  useEffect(() => {
    const a = from.current, t0 = performance.now();
    if (a === x || still()) { from.current = x; el.current!.textContent = f(x); return; }
    let id = 0;
    const step = (t: number) => {
      const k = Math.max(0, Math.min(1, (t - t0) / 700)), v = k === 1 ? x : a + (x - a) * (1 - (1 - k) ** 3);
      from.current = v;
      if (el.current) el.current.textContent = f(v);
      if (k < 1) id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [x, f]);
  return <span ref={el} suppressHydrationWarning>{f(from.current)}</span>;
}

/** Nilai yang menyala hijau atau merah sesaat ketika berubah. */
export function Flash({ v, children }: { v: number; children: React.ReactNode }) {
  const el = useRef<HTMLSpanElement>(null), old = useRef(v);
  useEffect(() => {
    const d = v - old.current;
    old.current = v;
    if (d && !still()) el.current?.animate([{ backgroundColor: `var(--${d > 0 ? "up" : "dn"}-soft)` }, { backgroundColor: "transparent" }], { duration: 1100, easing: "ease-out" });
  }, [v]);
  return <span ref={el} className="flash">{children}</span>;
}

/** Anak elemen yang berpindah urutan bergeser ke tempat barunya, yang baru muncul memudar masuk. Anak ditandai data-id. */
export function useFlip<T extends HTMLElement>(order: string, axis: "x" | "y" = "y") {
  const box = useRef<T>(null), seen = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const kids = [...(box.current?.children ?? [])] as HTMLElement[], next = new Map<string, number>();
    for (const e of kids) if (e.dataset.id) next.set(e.dataset.id, axis === "y" ? e.offsetTop : e.offsetLeft);
    const kept = [...next.keys()].filter((id) => seen.current.has(id)).length;
    // daftar yang berganti isi seluruhnya (pindah saringan) tidak perlu dianimasikan satu per satu
    if (kept && !still()) for (const e of kids) {
      const id = e.dataset.id, was = id ? seen.current.get(id) : undefined;
      if (!id) continue;
      const d = was === undefined ? 0 : was - next.get(id)!;
      if (was === undefined) e.animate([{ opacity: 0, backgroundColor: "var(--accent-soft)" }, { opacity: 1, backgroundColor: "var(--accent-soft)", offset: 0.3 }, { backgroundColor: "transparent" }], { duration: 1400, easing: "ease-out" });
      else if (d && Math.abs(d) < 900) e.animate([{ transform: `translate${axis.toUpperCase()}(${d}px)` }, { transform: "none" }], { duration: 420, easing: EASE });
    }
    seen.current = next;
  }, [order, axis]);
  return box;
}
