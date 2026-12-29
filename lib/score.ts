import { checks, fresh } from "./risk";
import type { Check, Coin, Part, Report, Win } from "./types";

export const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
/** Fokus utama, garis acuan, dan batas bawah nilai pasar. */
export const FOCUS = 100_000, REF = 1_000_000, FLOOR = 8_000;
/** Skor minimum untuk call. Koin di atas $100K harus lebih kuat. */
export const CALL_LOW = 65, CALL_HIGH = 75, WATCH = 50;
/** Trader minimum dalam 5 menit: untuk dinilai, dan untuk boleh jadi call. */
export const BUSY = 4, ACTIVE = 8;

const EMPTY: Win = { pc: 0, hc: 0, bv: 0, sv: 0, nb: 0, ns: 0, tr: 0, ob: 0, net: 0 };
const num = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? x : 0);
const win = (s: any): Win =>
  s ? { pc: num(s.priceChange), hc: num(s.holderChange), bv: num(s.buyVolume), sv: num(s.sellVolume), nb: num(s.numBuys), ns: num(s.numSells), tr: num(s.numTraders), ob: num(s.numOrganicBuyers), net: num(s.numNetBuyers) } : { ...EMPTY };
const link = (u: unknown) => (typeof u === "string" && /^https?:\/\//i.test(u) ? u.slice(0, 300) : undefined);

/** Ubah jawaban Jupiter Tokens V2 menjadi Coin. */
export function toCoin(t: any, now: number, chk = 0): Coin | null {
  const born = Date.parse(t?.firstPool?.createdAt ?? t?.createdAt ?? "");
  if (typeof t?.id !== "string" || !Number.isFinite(born)) return null;
  const s24 = win(t.stats24h);
  return {
    id: t.id, n: String(t.name ?? "").slice(0, 60), s: String(t.symbol ?? "").slice(0, 20), ic: link(t.icon), t: born,
    lp: t.launchpad ?? undefined, grad: !!t.graduatedAt, dev: t.dev ?? undefined,
    mc: num(t.mcap) || num(t.fdv), p: num(t.usdPrice), liq: num(t.liquidity), h: num(t.holderCount),
    top: typeof t.audit?.topHoldersPercentage === "number" ? t.audit.topHoldersPercentage : null,
    mintOff: t.audit?.mintAuthorityDisabled === true, freezeOff: t.audit?.freezeAuthorityDisabled === true,
    devMints: typeof t.audit?.devMints === "number" ? t.audit.devMints : null,
    devGrad: num(t.audit?.devMigrations), devBal: typeof t.audit?.devBalancePercentage === "number" ? t.audit.devBalancePercentage : null, sus: t.audit?.isSus === true || undefined,
    org: num(t.organicScore), tw: link(t.twitter), web: link(t.website), tg: link(t.telegram),
    m5: win(t.stats5m), h1: win(t.stats1h), v24: s24.bv + s24.sv, pc24: s24.pc,
    tags: Array.isArray(t.tags) ? t.tags : [], up: now, chk,
  };
}

const ramp = (x: number, a: number, b: number) => Math.max(0, Math.min(1, (x - a) / (b - a)));
const lramp = (x: number, a: number, b: number) => ramp(Math.log(Math.max(x, 1e-9)), Math.log(a), Math.log(b));
export const share = (w: Win) => (w.bv + w.sv > 0 ? w.bv / (w.bv + w.sv) : 0.5);
const usd = (x: number) => (x >= 1e6 ? `$${(x / 1e6).toFixed(2)}M` : x >= 1e3 ? `$${(x / 1e3).toFixed(x >= 1e5 ? 0 : 1)}K` : `$${x.toFixed(0)}`).replace(".", ",");
const pct = (x: number, d = 0) => `${x > 0 ? "+" : ""}${x.toFixed(d)}%`.replace(".", ",");

/** Likuiditasnya sudah ditarik habis. Jupiter berhenti memberi harga, jadi nilainya harus dianggap nol, bukan data hilang. */
export const rugged = (c: Coin) => c.chk > 0 && c.liq < 100 && c.mc <= 0;

/** Koin yang cukup hidup untuk dinilai. Dipakai juga untuk memilih koin pembanding acak. */
export const alive = (c: Coin, now: number) => now - c.t <= DAY && c.mc >= FLOOR && c.mc < REF && c.m5.tr >= BUSY;

/** Syarat wajib. Satu saja gagal, koin tidak bisa jadi call. */
export function blocks(c: Coin, now: number, safety = checks(c)): string[] {
  const b: string[] = [];
  if (now - c.t > DAY) b.push("Umurnya sudah lewat 24 jam");
  if (now - c.t < 3 * MIN) b.push("Baru lahir, tunggu data 3 menit pertama");
  if (c.mc >= REF) b.push("Market cap sudah di atas $1M");
  if (c.mc < FLOOR) b.push(`Market cap di bawah ${usd(FLOOR)}`);
  if (!c.mintOff) b.push("Pembuat masih bisa mencetak koin baru");
  if (!c.freezeOff) b.push("Pembuat masih bisa membekukan dompet");
  // tanpa launchpad, pembuat memegang sendiri likuiditasnya. Dalam uji 27 Des 2026 semua call yang jadi $0 berasal dari sini
  if (!c.lp) b.push("Tidak lewat launchpad, likuiditas bisa ditarik pembuatnya kapan saja");
  if (c.liq < 4_000) b.push("Likuiditas terlalu tipis untuk keluar");
  if (c.top === null) b.push("Data pemegang terbesar belum ada");
  else if (c.top > 45) b.push(`Para pemegang terbesar menguasai ${c.top.toFixed(0)}%`);
  for (const k of safety) if (k.tone === "bad") b.push(k.note);
  if (c.m5.tr < ACTIVE) b.push(`Kurang dari ${ACTIVE} trader dalam 5 menit`);
  if (c.h < 50) b.push("Pemegangnya belum sampai 50");
  if (c.m5.pc <= -25) b.push(`Harga jatuh ${pct(c.m5.pc)} dalam 5 menit`);
  else if (c.h1.pc <= -50) b.push(`Harga jatuh ${pct(c.h1.pc)} dalam 1 jam`);
  return b;
}

export function analyze(c: Coin, now: number, wallets = { kol: 0, smart: 0 }): Report {
  const s5 = share(c.m5), s1 = share(c.h1), ratio = c.mc > 0 ? c.liq / c.mc : 0;
  const net = wallets.kol + wallets.smart, safety = checks(c), tone = (t: Check["tone"]) => ({ ok: 1, none: 0.4, warn: 0, bad: 0 })[t];
  const dev = safety[0], rest = safety.slice(1);
  const parts: Part[] = [
    { k: "minat", label: "Minat trader", max: 20, got: 20 * lramp(c.m5.tr, 8, 200), note: `${c.m5.tr} trader dalam 5 menit` },
    { k: "beli", label: "Tekanan beli", max: 15, got: 9 * ramp(s5, 0.47, 0.62) + 6 * ramp(s1, 0.49, 0.56), note: `${(s5 * 100).toFixed(0)}% volume 5 menit adalah pembelian` },
    { k: "pemegang", label: "Pertumbuhan pemegang", max: 15, got: 8 * lramp(c.h, 50, 1200) + 7 * ramp(c.m5.hc, 0, 12), note: `${c.h} pemegang, ${pct(c.m5.hc, 1)} dalam 5 menit` },
    { k: "organik", label: "Pembeli organik", max: 15, got: 9 * ramp(c.org, 0, 60) + 6 * lramp(c.h1.ob || 0.1, 2, 60), note: `Skor organik ${c.org.toFixed(0)} dari 100` },
    { k: "likuiditas", label: "Likuiditas", max: 10, got: 5 * ramp(ratio, 0.05, 0.2) + 5 * lramp(c.liq, 4_000, 40_000), note: `${usd(c.liq)}, ${(ratio * 100).toFixed(0)}% dari market cap` },
    { k: "aman", label: "Sebaran koin", max: 10, got: 5 * (1 - ramp(c.top ?? 45, 14, 40)) + 5 * (rest.length ? rest.reduce((a, x) => a + tone(x.tone), 0) / rest.length : 0), note: `Para pemegang terbesar ${c.top === null ? "tidak diketahui" : `menguasai ${c.top.toFixed(0)}%`}, ${rest.filter((x) => x.tone === "ok").length} dari ${rest.length} pemeriksaan aman` },
    { k: "dev", label: "Rekam jejak pembuat", max: 5, got: dev.tone === "bad" || c.devMints === null ? 0 : 5 * (1 - lramp(c.devMints, 1, 20)), note: dev.note },
    { k: "harga", label: "Arah harga", max: 10, got: 5 * ramp(c.h1.pc, -10, 60) + 5 * ramp(c.m5.pc, -8, 10) * (1 - 0.7 * ramp(c.m5.pc, 60, 200)), note: `${pct(c.m5.pc)} dalam 5 menit, ${pct(c.h1.pc)} dalam 1 jam` },
  ];
  if (net !== 0) parts.push({ k: "dompet", label: "KOL dan smart wallet", max: 10, got: Math.max(-10, Math.min(10, wallets.kol * 5 + wallets.smart * 4)), note: net > 0 ? `${net} lebih banyak yang beli` : `${-net} lebih banyak yang jual` });
  const score = Math.round(Math.max(0, Math.min(100, parts.reduce((a, p) => a + p.got, 0))));

  const risks: string[] = [];
  if (c.top !== null && c.top > 28 && c.top <= 45) risks.push(`Para pemegang terbesar menguasai ${c.top.toFixed(0)}%`);
  for (const k of safety) if (k.tone === "warn") risks.push(k.note);
  if (c.m5.tr > 0 && (c.m5.nb + c.m5.ns) / c.m5.tr > 6) risks.push("Banyak transaksi dari sedikit dompet, bisa jadi bot");
  if (c.m5.pc > 80) risks.push(`Sudah naik ${pct(c.m5.pc)} dalam 5 menit, rawan koreksi`);
  if (c.org < 5) risks.push("Hampir tidak ada pembeli organik");
  if (!c.tw && !c.web && !c.tg) risks.push("Tidak ada akun sosial atau situs");
  if (ratio < 0.08) risks.push("Likuiditas kecil dibanding market cap");
  const bl = blocks(c, now, safety);
  const need = c.mc < FOCUS ? CALL_LOW : CALL_HIGH;
  // tanpa pembeli organik, keramaiannya bisa dibuat bot: cukup dipantau dulu
  const real = c.org >= 5, seen = fresh(c, now);
  const verdict = bl.length ? "lewat" : score >= need && real && seen ? "call" : score >= WATCH ? "pantau" : "lewat";
  return { score, verdict, parts, blocks: bl, risks, checks: safety, text: story(parts, bl, risks, verdict, need, score, real) };
}

const low = (s: string) => (/^[A-Z]{2}/.test(s) ? s : s[0].toLowerCase() + s.slice(1));
function story(parts: Part[], bl: string[], risks: string[], v: string, need: number, score: number, real: boolean): string {
  if (bl.length) return `Tidak lolos: ${low(bl[0])}.`;
  const by = [...parts].sort((a, b) => b.got / b.max - a.got / a.max);
  const best = by.slice(0, 2).map((p) => `${low(p.label)} (${p.note})`).join(" dan ");
  const weak = by[by.length - 1];
  const head = v === "call" ? `Paling kuat di ${best}.` : score >= need ? `Skornya cukup, tapi ${real ? "keamanannya belum selesai dipindai" : "belum ada bukti pembeli organik"}. Paling kuat di ${best}.` : `Skor ${score}, call butuh ${need}. Paling kuat di ${best}.`;
  const tail = risks.length ? ` Waspadai: ${low(risks[0])}.` : ` Paling lemah di ${low(weak.label)} (${weak.note}).`;
  return head + tail;
}
