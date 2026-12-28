"use client";
import { useEffect, useRef } from "react";
import { usd } from "@/lib/format";
import { moving } from "@/lib/look";
import type { Call, State } from "@/lib/types";

const X = [[3, "3 mnt"], [10, "10 mnt"], [30, "30 mnt"], [60, "1 jam"], [180, "3 jam"], [360, "6 jam"], [720, "12 jam"], [1440, "24 jam"]] as const;
const Y = [[10_000, "$10K"], [30_000, "$30K"], [100_000, "$100K"], [300_000, "$300K"], [1_000_000, "$1M"]] as const;
const lg = Math.log, X0 = lg(2), X1 = lg(1500), Y0 = lg(5_000), Y1 = lg(1_500_000), L = 48, R = 14, T = 14, B = 26;
interface Pt { id: string; x: number; y: number; r: number; tx: number; ty: number; tr: number; in: number; v?: string; s?: string; mc: number; sc: number; c?: Call; px: number; py: number }

/** Semua koin di bawah 24 jam: makin ke kanan makin tua, makin ke atas makin dekat $1M. Titik bergerak mengikuti harganya. */
export default function Radar({ s, sel, pick }: { s: State; sel: string | null; pick: (id: string) => void }) {
  const ref = useRef<HTMLCanvasElement>(null), pts = useRef(new Map<string, Pt>()), hover = useRef<string | null>(null), live = useRef({ s, sel });
  const api = useRef<{ aim: () => void; wake: () => void } | null>(null);
  live.current = { s, sel };

  useEffect(() => {
    const cv = ref.current!, g = cv.getContext("2d")!;
    let W = 0, H = 0, C: Record<string, string> = {}, font = "", raf = 0, last = 0, seen = true, first = true;
    const fx = (min: number) => L + ((Math.max(X0, Math.min(X1, lg(min))) - X0) / (X1 - X0)) * (W - L - R);
    const fy = (mc: number) => H - B - ((Math.max(Y0, Math.min(Y1, lg(Math.max(mc, 1)))) - Y0) / (Y1 - Y0)) * (H - T - B);
    const paint = () => { const css = getComputedStyle(cv); for (const k of ["accent", "watch", "ink", "mut", "line", "focus", "panel"]) C[k] = css.getPropertyValue(`--${k}`).trim(); font = css.fontFamily; };
    const size = () => {
      W = cv.clientWidth; H = cv.clientHeight;
      const D = Math.min(2, devicePixelRatio || 1);
      cv.width = Math.round(W * D); cv.height = Math.round(H * D);
      g.setTransform(D, 0, 0, D, 0, 0);
    };
    const aim = (jump = false) => {
      const { s } = live.current, now = performance.now(), m = pts.current, keep = new Set<string>();
      const calls = new Map(s.calls.filter((c) => s.now - c.t < 864e5).map((c) => [c.id, c])), rows = new Map(s.rows.map((r) => [r.c.id, r]));
      for (const [id, born, mc, tr, sc] of s.dots) {
        const tx = fx((s.now - born) / 60_000), ty = fy(mc), rad = 1.5 + Math.min(6.5, Math.sqrt(tr) * 0.45), c = calls.get(id), row = rows.get(id);
        const p = m.get(id) ?? { id, x: tx, y: ty, r: 0, in: first ? 0 : now } as Pt;
        Object.assign(p, { tx, ty, tr: rad, v: row?.r.verdict, s: c?.s ?? row?.c.s, mc, sc: c?.sc ?? sc, c, px: c ? fx((c.t - c.born) / 60_000) : 0, py: c ? fy(c.mc0) : 0 });
        if (jump || first) { p.x = tx; p.y = ty; p.r = rad; }
        m.set(id, p);
        keep.add(id);
      }
      for (const id of m.keys()) if (!keep.has(id)) m.delete(id);
      first = false;
    };
    const dot = (x: number, y: number, r: number) => { g.beginPath(); g.arc(x, y, Math.max(0, r), 0, 7); };
    const draw = (now: number) => {
      const { sel } = live.current, anim = moving();
      g.clearRect(0, 0, W, H);
      g.fillStyle = C.focus;
      g.fillRect(L, fy(100_000), W - L - R, H - B - fy(100_000));
      g.font = `12px ${font}`; g.textBaseline = "middle"; g.lineWidth = 1;
      for (const [v, t] of Y) {
        const y = Math.round(fy(v)) + 0.5, top = v === 1_000_000;
        g.strokeStyle = top ? C.accent : C.line;
        g.beginPath(); g.moveTo(L, y); g.lineTo(W - R, y); g.stroke();
        g.fillStyle = top ? C.accent : C.mut; g.textAlign = "right"; g.fillText(t, L - 8, y);
      }
      g.textAlign = "center"; g.fillStyle = C.mut;
      for (const [v, t] of X) if (W > 560 || ![10, 30, 180, 720].includes(v)) g.fillText(t, Math.min(W - R - 16, fx(v)), H - 9);
      const all = [...pts.current.values()], ease = anim ? 0.09 : 1;
      for (const p of all) {
        p.x += (p.tx - p.x) * ease; p.y += (p.ty - p.y) * ease; p.r += (p.tr - p.r) * ease;
        const born = (now - p.in) / 1100;
        if (anim && p.in && born < 1) { g.globalAlpha = (1 - born) * 0.7; g.strokeStyle = p.c ? C.accent : C.watch; dot(p.x, p.y, 3 + born * (p.c ? 30 : 13)); g.stroke(); }
        if (p.c) continue;
        g.globalAlpha = p.v === "pantau" ? 0.95 : p.v ? 0.6 : 0.32;
        g.fillStyle = p.v === "pantau" ? C.watch : C.mut;
        dot(p.x, p.y, p.r); g.fill();
      }
      // garis dari titik call ke posisi sekarang, dengan cahaya yang berjalan searah pergerakannya
      const used: [number, number, number][] = [];
      for (const p of all.filter((p) => p.c).sort((a, b) => b.c!.t - a.c!.t)) {
        const r = Math.max(4, p.r), len = Math.hypot(p.x - p.px, p.y - p.py);
        g.strokeStyle = g.fillStyle = C.accent;
        g.globalAlpha = 0.45; g.beginPath(); g.moveTo(p.px, p.py); g.lineTo(p.x, p.y); g.stroke();
        g.globalAlpha = 0.6; dot(p.px, p.py, 1.8); g.fill();
        if (anim) {
          const beat = (now / 2600 + (p.id.charCodeAt(0) % 10) / 10) % 1;
          if (len > 24) { g.globalAlpha = Math.sin(beat * Math.PI) * 0.95; dot(p.px + (p.x - p.px) * beat, p.py + (p.y - p.py) * beat, 2.2); g.fill(); }
          g.globalAlpha = (1 - beat) * 0.35; dot(p.x, p.y, r + beat * 9); g.stroke();
        }
        g.globalAlpha = 1; dot(p.x, p.y, r); g.fill();
        g.font = `600 12px ${font}`; g.textAlign = "left";
        const w = g.measureText(p.s ?? "").width, tx = p.x + r + 6 + w > W - R ? p.x - r - 6 - w : p.x + r + 6;
        if (!used.some(([a, b, d]) => Math.abs(b - p.y) < 14 && a < tx + w + 4 && tx < a + d + 4)) { used.push([tx, p.y, w]); g.fillStyle = C.ink; g.fillText(p.s ?? "", tx, p.y); }
      }
      g.globalAlpha = 1;
      const q = sel ? pts.current.get(sel) : undefined;
      if (q) { g.strokeStyle = C.ink; g.lineWidth = 1.5; dot(q.x, q.y, Math.max(4, q.r) + 5); g.stroke(); }
      const h = hover.current ? pts.current.get(hover.current) : undefined;
      if (h?.s) {
        const t = `${h.s}, ${usd(h.mc)}, skor ${h.sc}`;
        g.font = `600 12px ${font}`; g.textAlign = "left";
        const w = g.measureText(t).width + 16, x = Math.max(4, Math.min(W - w - 4, h.x - w / 2)), y = h.y > 50 ? h.y - 40 : h.y + 16;
        g.fillStyle = C.ink; g.beginPath(); g.roundRect(x, y, w, 25, 6); g.fill();
        g.fillStyle = C.panel; g.fillText(t, x + 8, y + 13);
      }
    };
    const loop = (t: number) => {
      raf = 0;
      if (t - last > 30) { last = t; draw(t); } // sekitar 30 gambar per detik sudah halus dan hemat baterai
      if (moving() && seen && !document.hidden) raf = requestAnimationFrame(loop);
    };
    const wake = () => { if (moving() && seen && !document.hidden) { if (!raf) raf = requestAnimationFrame(loop); } else { cancelAnimationFrame(raf); raf = 0; draw(performance.now()); } };
    const look = () => { paint(); wake(); };
    const ro = new ResizeObserver(() => { size(); if (W) { aim(true); draw(performance.now()); wake(); } });
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) wake(); });
    paint();
    ro.observe(cv);
    io.observe(cv);
    addEventListener("look", look);
    document.addEventListener("visibilitychange", wake);
    document.fonts?.ready.then(look);
    api.current = { aim, wake };
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); removeEventListener("look", look); document.removeEventListener("visibilitychange", wake); };
  }, []);
  useEffect(() => { if (!ref.current?.clientWidth) return; api.current?.aim(); api.current?.wake(); }, [s, sel]);

  const near = (e: React.MouseEvent) => {
    const b = ref.current!.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
    let best: string | null = null, d = 16;
    for (const p of pts.current.values()) { const q = p.s ? Math.hypot(p.x - x, p.y - y) : 99; if (q < d) { d = q; best = p.id; } }
    return best;
  };
  const over = (id: string | null) => { if (hover.current === id) return; hover.current = id; ref.current!.style.cursor = id ? "pointer" : "default"; api.current?.wake(); };
  return <canvas ref={ref} className="radar" role="img" aria-label="Peta koin Solana di bawah 24 jam menurut umur dan market cap. Daftar lengkap ada di tabel di bawahnya."
    onClick={(e) => { const id = near(e); if (id) pick(id); }} onMouseMove={(e) => over(near(e))} onMouseLeave={() => over(null)} />;
}
