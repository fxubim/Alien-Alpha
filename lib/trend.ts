import type { Coin, Trend } from "./types";

/** Bobot tiap daftar. Boost DexScreener dibayar pemilik koin, jadi bobotnya paling kecil. */
export const LISTS: Record<string, { label: string; w: number; size: number }> = {
  jup5: { label: "Jupiter 5 menit", w: 20, size: 100 },
  jup1: { label: "Jupiter 1 jam", w: 20, size: 100 },
  gt: { label: "GeckoTerminal", w: 25, size: 20 },
  cg: { label: "Dicari di CoinGecko", w: 25, size: 15 },
  boost: { label: "Boost DexScreener", w: 10, size: 30 },
};
const SKIP = new Set("SOL WSOL USDC USDT USDS USDG PYUSD USD1 USDE JITOSOL JUPSOL MSOL BNSOL BSOL INF WBTC CBBTC ZBTC WETH ETH JLP SYRUPUSDC EURC FDUSD JUPUSD".split(" "));

/** Koin dasar, stablecoin, dan saham token bukan yang dicari di sini. */
export const notable = (c: Coin) => !SKIP.has(c.s.toUpperCase()) && !c.tags.some((t) => /^(lst|stable|stablecoin|stocks?|rwa|xstocks?|equities|jup-lend-earn)$/i.test(t));

export function rankTrend(lists: Record<string, string[]>, watch: Map<string, number>): Trend[] {
  const m = new Map<string, Trend>();
  for (const [k, ids] of Object.entries(lists)) {
    const L = LISTS[k];
    if (!L) continue;
    [...new Set(ids)].slice(0, L.size).forEach((id, i) => {
      const x = m.get(id) ?? { id, score: 0, src: [], watch: watch.get(id) };
      x.score += L.w * (1 - (0.75 * i) / L.size);
      x.src.push({ k, rank: i + 1 });
      m.set(id, x);
    });
  }
  return [...m.values()].map((x) => ({ ...x, score: Math.round(x.score) })).sort((a, b) => b.score - a.score);
}
