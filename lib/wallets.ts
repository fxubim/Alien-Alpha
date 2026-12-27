import type { Smart, Trade } from "./types";

export const SOL = "So11111111111111111111111111111111111111112";
const STABLE = new Set(["EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB"]);
export const MIN_USD = 20;

/** Baca jual beli satu dompet dari transaksi mentah. null = bukan jual beli (kiriman spam, transfer, gagal). */
export function parseTrade(tx: any, w: string, solUsd: number): Pick<Trade, "side" | "mint" | "amt" | "usd" | "t"> | null {
  const meta = tx?.meta, keys: any[] = tx?.transaction?.message?.accountKeys ?? [];
  if (!meta || meta.err) return null;
  const i = keys.findIndex((k) => (k.pubkey ?? k) === w);
  if (i < 0 || keys[i].signer === false) return null; // dompet lain bisa menyebut alamat KOL, hanya tanda tangannya sendiri yang dihitung
  const d = new Map<string, number>();
  const add = (list: any[], sign: number) => {
    for (const b of list ?? []) if (b.owner === w) d.set(b.mint, (d.get(b.mint) ?? 0) + sign * Number(b.uiTokenAmount?.uiAmountString ?? b.uiTokenAmount?.uiAmount ?? 0));
  };
  add(meta.preTokenBalances, -1);
  add(meta.postTokenBalances, 1);
  let quote = (((meta.postBalances?.[i] ?? 0) - (meta.preBalances?.[i] ?? 0) + (i === 0 ? meta.fee ?? 0 : 0)) / 1e9 + (d.get(SOL) ?? 0)) * solUsd;
  for (const s of STABLE) quote += d.get(s) ?? 0;
  const toks = [...d].filter(([m, x]) => m !== SOL && !STABLE.has(m) && Math.abs(x) > 1e-9);
  if (!toks.length) return null;
  const [mint, amt] = toks.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0];
  if (amt * quote >= 0 || Math.abs(quote) < MIN_USD) return null; // koin masuk harus dibayar, koin keluar harus dibayar balik
  return { side: amt > 0 ? "b" : "s", mint, amt: Math.abs(amt), usd: Math.abs(quote), t: (tx.blockTime ?? 0) * 1000 };
}

/** Transaksi GeckoTerminal milik dompet yang dikenal. */
export function matchTrades(data: any[], mint: string, known: Map<string, { nm: string; k: Trade["k"] }>): Trade[] {
  const out: Trade[] = [];
  for (const { attributes: a } of data ?? []) {
    const who = known.get(a?.tx_from_address);
    const t = Date.parse(a?.block_timestamp), usd = Number(a?.volume_in_usd), buy = a?.kind === "buy";
    const amt = Number(buy ? a?.to_token_amount : a?.from_token_amount);
    if (!who || !Number.isFinite(t) || !(usd >= MIN_USD) || !a.tx_hash) continue;
    out.push({ id: a.tx_hash, t, w: a.tx_from_address, nm: who.nm, k: who.k, side: buy ? "b" : "s", mint, amt, usd });
  }
  return out;
}

/** Berapa dompet bersih yang beli dikurangi yang jual, per koin. */
export function netWallets(trades: Trade[], since: number): Map<string, { kol: number; smart: number }> {
  const per = new Map<string, Map<string, { k: Trade["k"]; v: number }>>();
  for (const x of trades) {
    if (x.t < since) continue;
    const m = per.get(x.mint) ?? new Map();
    per.set(x.mint, m);
    const o = m.get(x.w) ?? { k: x.k, v: 0 };
    o.v += x.side === "b" ? x.usd : -x.usd;
    m.set(x.w, o);
  }
  const out = new Map<string, { kol: number; smart: number }>();
  for (const [mint, m] of per) {
    const r = { kol: 0, smart: 0 };
    for (const { k, v } of m.values()) r[k] += Math.sign(v);
    out.set(mint, r);
  }
  return out;
}

/** Aturan smart wallet Alien Scope: minimal 3 koin selesai dijual, 60% untung, total untung $1.000, bukan bot. */
export function pickSmart(ledger: Record<string, Record<string, number[]>>, max = 150): Smart[] {
  const out: (Smart & { last: number })[] = [];
  for (const [w, toks] of Object.entries(ledger ?? {})) {
    const all = Object.entries(toks);
    if (w.startsWith("0x") || !all.some(([k]) => k.startsWith("solana:")) || all.some(([, p]) => p[5] >= 20)) continue;
    const done = all.filter(([, p]) => p[3] >= 150).map(([, p]) => p);
    if (done.length < 3) continue;
    const win = done.filter((p) => p[2] > p[3] * 0.05).length / done.length, pnl = done.reduce((a, p) => a + p[2], 0);
    if (win >= 0.6 && pnl >= 1000) out.push({ w, pnl: Math.round(pnl), win, n: done.length, last: Math.max(...all.map(([, p]) => p[4])) });
  }
  return out.sort((a, b) => b.last - a.last).slice(0, max).map(({ last: _, ...x }) => x);
}
