import { DAY, MIN, REF, rugged } from "./score";
import type { Call, Coin } from "./types";

export const MARKS = [15, 60, 360, 1440];
/** Naikkan setiap kali syarat atau skor berubah, supaya rapor tidak mencampur aturan lama dan baru. */
export const RULES = 3;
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

/** Satu batang harga: [detik, buka, tertinggi, terendah, tutup, volume]. */
export type Candle = [t: number, o: number, h: number, l: number, c: number, v: number];
/** Menit terakhir yang riwayatnya sudah bisa dan masih perlu dilengkapi. 0 = belum perlu. */
export function gapAt(x: Call, now: number): number {
  const done = MARKS.filter((m) => now - x.t > m * MIN * 1.4 + 10 * MIN);
  const last = done.at(-1) ?? 0;
  return last > (x.f ?? 0) && done.some((m) => x.m[m] === undefined) ? last : 0;
}
/** Isi menit yang terlewat saat pencatat mati, dari riwayat harga. Memakai harga tutup, karena sumbu sesaat tidak bisa dijual. */
export function backfill(x: Call, list: Candle[], supply: number, upTo: number): boolean {
  const all = list.map(([t, , , , c]) => [t * 1000 + 5 * MIN, c * supply] as const).sort((a, b) => a[0] - b[0]);
  const at = (t: number) => all.filter((k) => k[0] <= t + 5 * MIN).at(-1)?.[1];
  const base = at(x.t);
  if (!base || base > x.mc0 * 2.5 || base < x.mc0 / 2.5) return false; // pool atau jumlah koinnya tidak cocok: lebih baik kosong daripada salah
  for (const m of MARKS) if (m <= upTo && x.m[m] === undefined) x.m[m] = x.last === 0 && x.t + m * MIN >= x.up ? 0 : at(x.t + m * MIN)!;
  for (const [t, mc] of all) if (t > x.t + 5 * MIN && t <= x.t + DAY) {
    x.peak = Math.max(x.peak, mc);
    x.low = Math.min(x.low, mc);
    if (mc >= REF && (!x.hit || t < x.hit)) x.hit = t;
  }
  return true;
}

/** Gabungkan catatan robot dan browser. Satu koin satu call: yang paling awal menang, puncaknya disatukan. */
export function mergeCalls(a: Call[], b: Call[]): Call[] {
  const out = new Map<string, Call>();
  for (const x of [...a, ...b]) {
    const o = out.get(x.id);
    if (!o) { out.set(x.id, { ...x, m: { ...x.m } }); continue; }
    const first = x.t < o.t ? x : o, late = x.up > o.up ? x : o;
    out.set(x.id, { ...first, m: x.t === o.t ? { ...o.m, ...x.m } : { ...first.m }, f: x.t === o.t ? Math.max(x.f ?? 0, o.f ?? 0) : first.f, last: late.last, up: late.up, peak: Math.max(x.peak, o.peak), low: Math.min(x.low, o.low), hit: x.hit && o.hit ? Math.min(x.hit, o.hit) : x.hit ?? o.hit });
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
