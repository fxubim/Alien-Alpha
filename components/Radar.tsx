"use client";
import { useEffect, useRef } from "react";
import type { State } from "@/lib/types";

const X = [[3, "3 mnt"], [10, "10 mnt"], [30, "30 mnt"], [60, "1 jam"], [180, "3 jam"], [360, "6 jam"], [720, "12 jam"], [1440, "24 jam"]] as const;
const Y = [[10_000, "$10K"], [30_000, "$30K"], [100_000, "$100K"], [300_000, "$300K"], [1_000_000, "$1M"]] as const;
const lg = Math.log, X0 = lg(2), X1 = lg(1500), Y0 = lg(5_000), Y1 = lg(1_500_000);

/** Semua koin di bawah 24 jam: makin ke kanan makin tua, makin ke atas makin dekat $1M. */
export default function Radar({ s, sel, pick }: { s: State; sel: string | null; pick: (id: string) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const hit = useRef<{ id: string; x: number; y: number }[]>([]);
  const data = useRef({ s, sel });
  data.current = { s, sel };

  useEffect(() => {
    const cv = ref.current!, draw = () => {
      const { s, sel } = data.current, g = cv.getContext("2d")!, W = cv.clientWidth, H = cv.clientHeight, D = Math.min(2, devicePixelRatio || 1);
      if (!W) return;
      if (cv.width !== W * D || cv.height !== H * D) { cv.width = W * D; cv.height = H * D; }
      const css = getComputedStyle(cv), col = (n: string) => css.getPropertyValue(n).trim(), font = css.fontFamily;
      const L = 44, R = 12, T = 12, B = 24;
      const px = (min: number) => L + ((Math.max(X0, Math.min(X1, lg(min))) - X0) / (X1 - X0)) * (W - L - R);
      const py = (mc: number) => H - B - ((Math.max(Y0, Math.min(Y1, lg(mc))) - Y0) / (Y1 - Y0)) * (H - T - B);
      g.setTransform(D, 0, 0, D, 0, 0);
      g.clearRect(0, 0, W, H);
      g.fillStyle = col("--focus");
      g.fillRect(L, py(100_000), W - L - R, H - B - py(100_000));
      g.font = `12px ${font}`;
      g.textBaseline = "middle";
      g.lineWidth = 1;
      for (const [v, t] of Y) {
        const y = Math.round(py(v)) + 0.5, ref = v === 1_000_000;
        g.strokeStyle = ref ? col("--gold") : col("--line");
        g.beginPath(); g.moveTo(L, y); g.lineTo(W - R, y); g.stroke();
        g.fillStyle = ref ? col("--gold") : col("--mut"); g.textAlign = "right"; g.fillText(t, L - 7, y);
      }
      g.textAlign = "center"; g.fillStyle = col("--mut");
      for (const [v, t] of X) if (W > 560 || ![10, 30, 180, 720].includes(v)) g.fillText(t, Math.min(W - R - 16, px(v)), H - 9);
      const called = new Map(s.calls.filter((c) => s.now - c.t < 864e5).map((c) => [c.id, c])), rows = new Map(s.rows.map((r) => [r.c.id, r]));
      const pts = s.dots.map(([id, born, mc, tr]) => ({ id, x: px((s.now - born) / 60_000), y: py(mc), r: 1.4 + Math.min(6, Math.sqrt(tr) * 0.42), c: called.get(id), v: rows.get(id)?.r.verdict, sc: rows.get(id)?.r.score ?? 0 }));
      hit.current = pts;
      for (const p of pts) if (!p.c) {
        g.globalAlpha = p.v === "pantau" ? 0.95 : p.v ? 0.55 : 0.28;
        g.fillStyle = p.v === "pantau" ? col("--blue") : col("--mut");
        g.beginPath(); g.arc(p.x, p.y, p.r, 0, 7); g.fill();
      }
      g.globalAlpha = 1;
      // garis dari titik call ke posisi sekarang
      const used: [number, number, number][] = [];
      for (const p of pts.filter((p) => p.c).sort((a, b) => b.c!.sc - a.c!.sc)) {
        const c = p.c!, x0 = px((c.t - c.born) / 60_000), y0 = py(c.mc0);
        g.strokeStyle = g.fillStyle = col("--gold");
        g.globalAlpha = 0.55; g.beginPath(); g.moveTo(x0, y0); g.lineTo(p.x, p.y); g.stroke(); g.globalAlpha = 1;
        g.beginPath(); g.arc(p.x, p.y, Math.max(3.5, p.r), 0, 7); g.fill();
        g.font = `600 12px ${font}`; g.textAlign = "left";
        const w = g.measureText(c.s).width, tx = p.x + p.r + 5 + w > W - R ? p.x - p.r - 5 - w : p.x + p.r + 5;
        if (!used.some(([a, b, d]) => Math.abs(b - p.y) < 13 && a < tx + w + 4 && tx < a + d + 4)) { used.push([tx, p.y, w]); g.fillStyle = col("--ink"); g.fillText(c.s, tx, p.y); }
      }
      const q = pts.find((p) => p.id === sel);
      if (q) { g.strokeStyle = col("--ink"); g.lineWidth = 1.5; g.beginPath(); g.arc(q.x, q.y, Math.max(3.5, q.r) + 4, 0, 7); g.stroke(); }
    };
    draw();
    (cv as any)._draw = draw;
    const ro = new ResizeObserver(draw);
    ro.observe(cv);
    return () => ro.disconnect();
  }, []);
  useEffect(() => { (ref.current as any)?._draw?.(); }, [s, sel]);

  const near = (e: React.MouseEvent) => {
    const b = ref.current!.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
    const known = new Set(s.rows.map((r) => r.c.id).concat(Object.keys(s.coins)));
    return hit.current.filter((p) => known.has(p.id)).map((p) => ({ p, d: Math.hypot(p.x - x, p.y - y) })).filter((q) => q.d < 16).sort((a, b) => a.d - b.d)[0]?.p.id;
  };
  return <canvas ref={ref} className="radar" role="img" aria-label="Peta koin Solana di bawah 24 jam menurut umur dan market cap. Daftar lengkap ada di tabel di bawahnya."
    onClick={(e) => { const id = near(e); if (id) pick(id); }} onMouseMove={(e) => { ref.current!.style.cursor = near(e) ? "pointer" : "default"; }} />;
}
