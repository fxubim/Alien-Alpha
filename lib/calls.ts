import { DAY, MIN, REF, rugged } from "./score";
import type { Call, Coin } from "./types";

export const MARKS = [15, 60, 360, 1440];
/** Naikkan setiap kali syarat atau skor berubah, supaya rapor tidak mencampur aturan lama dan baru. */
export const RULES = 2;
export const KEEP = 7 * DAY;

export const newCall = (c: Coin, now: number, by: Call["by"], sc: number, text: string): Call => ({
  id: c.id, s: c.s, n: c.n, ic: c.ic, t: now, born: c.t, by, mc0: c.mc, sc, text, peak: c.mc, low: c.mc, last: c.mc, up: now, m: {}, rv: RULES, hit: c.mc >= REF ? now : null,
});

/** Catat harga terbaru sebuah call. Hanya 24 jam pertama yang dihitung. */
export function follow(x: Call, c: Coin | undefined): void {
  if (!c || c.up <= x.up || (c.mc <= 0 && !rugged(c)) || c.up - x.t > DAY + 10 * MIN) return;
  for (const m of MARKS) if (x.m[m] === undefined && c.up >= x.t + m * MIN && c.up < x.t + m * MIN * 1.4 + 5 * MIN) x.m[m] = c.mc;
  x.last = c.mc;
  x.up = c.up;
  x.peak = Math.max(x.peak, c.mc);
  x.low = Math.min(x.low, c.mc);
  if (!x.hit && c.mc >= REF) x.hit = c.up;
}

/** Gabungkan catatan robot dan browser. Satu koin satu call: yang paling awal menang, puncaknya disatukan. */
export function mergeCalls(a: Call[], b: Call[]): Call[] {
  const out = new Map<string, Call>();
  for (const x of [...a, ...b]) {
    const o = out.get(x.id);
    if (!o) { out.set(x.id, { ...x, m: { ...x.m } }); continue; }
    const first = x.t < o.t ? x : o, late = x.up > o.up ? x : o;
    out.set(x.id, { ...first, m: { ...first.m }, last: late.last, up: late.up, peak: Math.max(x.peak, o.peak), low: Math.min(x.low, o.low), hit: x.hit && o.hit ? Math.min(x.hit, o.hit) : x.hit ?? o.hit });
  }
  return [...out.values()].sort((p, q) => q.t - p.t);
}

export interface Stats { n: number; med: number | null; twice: number; half: number; hit: number }
const median = (a: number[]) => (a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : null);

/** Hasil call yang umurnya sudah lewat satu jam. */
export function stats(calls: Call[], now: number): Stats {
  const done = calls.filter((x) => now - x.t >= 60 * MIN && x.m[60] !== undefined);
  return {
    n: done.length,
    med: median(done.map((x) => (x.m[60] / x.mc0 - 1) * 100)),
    twice: done.filter((x) => x.peak >= 2 * x.mc0).length,
    half: done.filter((x) => x.low <= 0.5 * x.mc0).length,
    hit: done.filter((x) => x.hit).length,
  };
}
