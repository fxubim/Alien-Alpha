import { describe, expect, it } from "vitest";
import kol from "../config/kol.json";
import { follow, mergeCalls, newCall, stats } from "../lib/calls";
import { every } from "../lib/engine";
import { decode58, encode58, tradeAccounts } from "../lib/pda";
import { alive, analyze, blocks, HOUR, MIN, toCoin } from "../lib/score";
import { notable, rankTrend } from "../lib/trend";
import type { Coin } from "../lib/types";
import { matchTrades, netWallets, parseTrade, pickSmart, SOL } from "../lib/wallets";

const now = 1_800_000_000_000;
const s = (o = {}) => ({ priceChange: 5, holderChange: 10, buyVolume: 6500, sellVolume: 3500, numBuys: 200, numSells: 120, numTraders: 180, numOrganicBuyers: 50, numNetBuyers: 60, ...o });
const raw = (o: any = {}) => ({
  id: "A".repeat(43), name: "Uji", symbol: "UJI", launchpad: "pump.fun", firstPool: { createdAt: new Date(now - HOUR).toISOString() }, mcap: 60_000, usdPrice: 0.00006, liquidity: 15_000, holderCount: 900,
  audit: { mintAuthorityDisabled: true, freezeAuthorityDisabled: true, topHoldersPercentage: 15, devMints: 1 }, organicScore: 55, twitter: "https://x.com/a", stats5m: s(), stats1h: s({ priceChange: 60 }), stats24h: s(), ...o,
});
const coin = (o: any = {}): Coin => toCoin(raw(o), now)!;

describe("skor dan call", () => {
  it("memanggil koin kuat di bawah $100K", () => expect(analyze(coin(), now).verdict).toBe("call"));
  it("menuntut skor lebih tinggi di atas $100K", () => {
    const mid = { stats5m: s({ numTraders: 60, holderChange: 4, buyVolume: 5700, sellVolume: 4300 }), organicScore: 35 };
    const a = analyze(coin({ ...mid, liquidity: 9_000, holderCount: 450 }), now), b = analyze(coin({ ...mid, mcap: 160_000, liquidity: 24_000, holderCount: 450 }), now);
    expect(a.score).toBeGreaterThanOrEqual(65);
    expect(a.score).toBeLessThan(75);
    expect(a.verdict).toBe("call");
    expect(b.score).toBeLessThan(75);
    expect(b.verdict).toBe("pantau");
  });
  it("menolak koin yang gagal syarat wajib, setinggi apa pun skornya", () => {
    const bad: any[] = [
      { mcap: 1_200_000 }, { firstPool: { createdAt: new Date(now - 25 * HOUR).toISOString() } }, { firstPool: { createdAt: new Date(now - MIN).toISOString() } },
      { audit: { ...raw().audit, mintAuthorityDisabled: undefined } }, { audit: { ...raw().audit, topHoldersPercentage: 60 } }, { audit: { ...raw().audit, topHoldersPercentage: undefined } },
      { stats5m: s({ priceChange: -30 }) }, { liquidity: 1000 }, { launchpad: undefined },
    ];
    for (const b of bad) { expect(blocks(coin(b), now).length).toBeGreaterThan(0); expect(analyze(coin(b), now).verdict).toBe("lewat"); }
  });
  it("skor tetap 0 sampai 100 dan dompet yang jual menurunkannya", () => {
    const base = analyze(coin(), now).score;
    expect(analyze(coin(), now, { kol: 5, smart: 5 }).score).toBeLessThanOrEqual(100);
    expect(analyze(coin(), now, { kol: -2, smart: 0 }).score).toBe(base - 10);
    expect(analyze(coin({ stats5m: undefined, stats1h: undefined, liquidity: 0, holderCount: 0, organicScore: 0 }), now, { kol: -5, smart: 0 }).score).toBeGreaterThanOrEqual(0);
  });
  it("tidak memanggil koin tanpa pembeli organik", () => {
    const r = analyze(coin({ organicScore: 0, stats5m: s({ numTraders: 400, holderChange: 20 }) }), now);
    expect(r.score).toBeGreaterThanOrEqual(65);
    expect(r.verdict).toBe("pantau");
  });
  it("membuang tautan yang bukan http", () => expect(coin({ twitter: "javascript:alert(1)" }).tw).toBeUndefined());
  it("alive membatasi umur dan market cap", () => { expect(alive(coin(), now)).toBe(true); expect(alive(coin({ mcap: 2e6 }), now)).toBe(false); });
});

describe("jadwal baca ulang", () => {
  it("koin mati dibuang, koin yang dicatat tidak pernah", () => {
    const dead = coin({ stats5m: s({ numTraders: 0 }), holderCount: 5, mcap: 3000, firstPool: { createdAt: new Date(now - 2 * HOUR).toISOString() } });
    expect(every(dead, now, false)).toBeNull();
    expect(every(dead, now, true)).toBe(2 * MIN);
    expect(every(coin(), now, false)).toBe(MIN);
  });
});

describe("catatan hasil", () => {
  it("mengikuti harga, mencatat puncak, menit ke-60, dan $1M", () => {
    const x = newCall(coin(), now, "robot", 70, "");
    follow(x, { ...coin({ mcap: 150_000 }), up: now + 61 * MIN });
    follow(x, { ...coin({ mcap: 1_100_000 }), up: now + 90 * MIN });
    follow(x, { ...coin({ mcap: 20_000 }), up: now + 100 * MIN });
    expect(x).toMatchObject({ peak: 1_100_000, low: 20_000, last: 20_000, hit: now + 90 * MIN });
    expect(x.m[60]).toBe(150_000);
    expect(x.m[15]).toBeUndefined(); // tidak terbaca pada waktunya, jangan diisi harga menit lain
    expect(stats([x], now + 2 * HOUR)).toMatchObject({ n: 1, med: 150, twice: 1, half: 1, hit: 1 });
    follow(x, { ...coin({ mcap: 9e6 }), up: now + 30 * HOUR });
    expect(x.peak).toBe(1_100_000);
  });
  it("likuiditas yang ditarik dicatat sebagai rugi total, bukan data hilang", () => {
    const x = newCall(coin(), now, "robot", 70, "");
    follow(x, { ...coin({ mcap: undefined, liquidity: 5_000 }), up: now + 30 * MIN, chk: 3 });
    expect(x.last).toBe(60_000);
    follow(x, { ...coin({ mcap: undefined, liquidity: 0.002 }), up: now + 62 * MIN, chk: 4 });
    expect(x).toMatchObject({ last: 0, low: 0 });
    expect(stats([x], now + 2 * HOUR)).toMatchObject({ n: 1, med: -100, half: 1 });
  });
  it("satu koin satu call saat robot dan browser digabung", () => {
    const a = newCall(coin(), now, "browser", 70, ""), b = { ...newCall(coin({ mcap: 40_000 }), now - 5 * MIN, "robot", 66, ""), peak: 90_000 };
    const m = mergeCalls([a], [b]);
    expect(m).toHaveLength(1);
    expect(m[0]).toMatchObject({ by: "robot", mc0: 40_000, peak: 90_000, last: 60_000 });
  });
});

describe("dompet", () => {
  const W = "W".repeat(43), M = "M".repeat(43);
  const tx = (o: any = {}) => ({ blockTime: now / 1000, transaction: { message: { accountKeys: [{ pubkey: W, signer: o.signer ?? true }] } }, meta: { err: o.err ?? null, fee: 5000, preBalances: [5e9], postBalances: [(o.sol ?? 4) * 1e9 - 5000], preTokenBalances: o.pre ?? [], postTokenBalances: o.post ?? [] } });
  const bal = (mint: string, x: number) => ({ owner: W, mint, uiTokenAmount: { uiAmountString: String(x) } });
  it("membaca pembelian dan penjualan", () => {
    expect(parseTrade(tx({ post: [bal(M, 100)] }), W, 200)).toMatchObject({ side: "b", mint: M, amt: 100, usd: 200 });
    expect(parseTrade(tx({ sol: 6, pre: [bal(M, 100)], post: [bal(M, 40)] }), W, 200)).toMatchObject({ side: "s", amt: 60, usd: 200 });
  });
  it("mengabaikan kiriman spam, transfer, dan transaksi gagal", () => {
    expect(parseTrade(tx({ signer: false, post: [bal(M, 100)] }), W, 200)).toBeNull();
    expect(parseTrade(tx({ sol: 5, post: [bal(M, 100)] }), W, 200)).toBeNull();
    expect(parseTrade(tx({ err: {}, post: [bal(M, 100)] }), W, 200)).toBeNull();
    expect(parseTrade(tx({ post: [bal(SOL, 1)] }), W, 200)).toBeNull();
  });
  it("mencocokkan transaksi GeckoTerminal dan menghitung dompet bersih", () => {
    const a = (k: string, u: number) => ({ attributes: { tx_from_address: W, block_timestamp: new Date(now).toISOString(), volume_in_usd: String(u), kind: k, to_token_amount: "5", from_token_amount: "5", tx_hash: k + u } });
    const t = matchTrades([a("buy", 300), a("sell", 100), { attributes: { tx_from_address: "lain" } }], M, new Map([[W, { nm: "Budi", k: "kol" }]]));
    expect(t).toHaveLength(2);
    expect(netWallets(t, 0).get(M)).toEqual({ kol: 1, smart: 0 });
  });
  it("smart wallet perlu tiga koin selesai dan bukan bot", () => {
    const p = (pnl: number, hr = 1) => [0, 0, pnl, 500, now, hr];
    const L = { [W]: { "solana:a": p(600), "solana:b": p(600), "solana:c": p(-100) }, x: { "solana:a": p(5000) }, bot: { "solana:a": p(900, 30), "solana:b": p(900), "solana:c": p(900) } };
    expect(pickSmart(L as any).map((x) => x.w)).toEqual([W]);
  });
  it("daftar KOL: alamat unik, sah, dan punya dua sumber", () => {
    expect(new Set(kol.wallets.map((k) => k.address)).size).toBe(kol.wallets.length);
    for (const k of kol.wallets) { expect(k.address).toMatch(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/); expect(new Set(k.sources.map((u) => new URL(u).host)).size).toBeGreaterThan(1); }
  });
});

describe("alamat pendamping", () => {
  it("menghasilkan alamat Solana yang sah", () => {
    expect(encode58(decode58(SOL))).toBe(SOL);
    expect(tradeAccounts("CyaE1VxvBrahnPWkqm5VsdCvyS2QmNht2UFrKJHga54o").every((a) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a))).toBe(true);
  });
});

describe("trending", () => {
  it("koin di banyak daftar mengalahkan koin nomor satu di satu daftar", () => {
    const r = rankTrend({ jup5: ["b", "a"], gt: ["a"], cg: ["a"], boost: ["c"] }, new Map([["a", 120]]));
    expect(r[0]).toMatchObject({ id: "a", watch: 120 });
    expect(r[r.length - 1].id).toBe("c");
  });
  it("menyaring stablecoin dan saham token", () => { expect(notable(coin({ symbol: "USDC" }))).toBe(false); expect(notable(coin({ tags: ["xstocks"] }))).toBe(false); expect(notable(coin())).toBe(true); });
});
