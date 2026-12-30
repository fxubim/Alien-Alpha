import { afterEach, describe, expect, it, vi } from "vitest";
import kol from "../config/kol.json";
import { backfill, type Candle, fillOld, follow, gapAt, mergeCalls, newCall, signs, stats } from "../lib/calls";
import { awake, Engine, every } from "../lib/engine";
import { decode58, encode58, tradeAccounts } from "../lib/pda";
import { checks, toScan } from "../lib/risk";
import { alive, analyze, blocks, HOUR, MIN, toCoin } from "../lib/score";
import { notable, rankTrend } from "../lib/trend";
import type { Coin, Call, Scan } from "../lib/types";
import { matchTrades, netWallets, parseTrade, pickSmart, SOL } from "../lib/wallets";

const now = 1_800_000_000_000;
const s = (o = {}) => ({ priceChange: 5, holderChange: 10, buyVolume: 6500, sellVolume: 3500, numBuys: 200, numSells: 120, numTraders: 180, numOrganicBuyers: 50, numNetBuyers: 60, ...o });
const raw = (o: any = {}) => ({
  id: "A".repeat(43), name: "Uji", symbol: "UJI", launchpad: "pump.fun", firstPool: { createdAt: new Date(now - HOUR).toISOString() }, mcap: 60_000, usdPrice: 0.00006, liquidity: 15_000, holderCount: 900,
  audit: { mintAuthorityDisabled: true, freezeAuthorityDisabled: true, topHoldersPercentage: 15, devMints: 1 }, organicScore: 55, twitter: "https://x.com/a", stats5m: s(), stats1h: s({ priceChange: 60 }), stats24h: s(), ...o,
});
const scan = (o: Partial<Scan> = {}): Scan => ({ at: now, lock: 100, ins: 2, net: 3, max: 3, trap: false, past: 0, ...o });
const coin = (o: any = {}, sc: Scan | undefined = scan()): Coin => ({ ...toCoin(raw(o), now)!, sc });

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

describe("pembuat dan keamanan", () => {
  const seen = (c: Coin) => analyze(c, now);
  const report = (o: any = {}) => ({
    token: { supply: 1000 }, topHolders: [{ address: "a1", owner: "pool", pct: 60 }, { address: "a2", owner: "kunci", pct: 20 }, { address: "a3", owner: "orang", pct: 6 }],
    markets: [{ pubkey: "kecil", lp: { lpLockedPct: 0, quoteUSD: 10, baseUSD: 10 } }, { pubkey: "pool", lp: { lpLockedPct: 100, quoteUSD: 9000, baseUSD: 9000 } }],
    knownAccounts: { kunci: { type: "LOCKER" }, orang: { type: "CREATOR" } }, insiderNetworks: [{ currentHolding: 100 }, { currentHolding: 50 }], graphInsidersDetected: 9, ...o,
  });
  it("meringkas laporan RugCheck: pool terbesar yang dinilai, pool dan pengunci bukan pemegang", () => {
    expect(toScan(report(), now)).toMatchObject({ lock: 100, ins: 15, net: 9, max: 6, trap: false });
    expect(toScan(report({ transferFee: { pct: 5 } }), now)!.trap).toBe(true);
    expect(toScan(report({ token_extensions: { permanentDelegate: "x" } }), now)!.trap).toBe(true);
  });
  it("laporan yang belum lengkap berarti belum tahu, bukan aman", () => {
    for (const bad of [null, {}, report({ markets: [] }), report({ token: null })]) expect(toScan(bad, now)).toBeNull();
    expect(checks(coin({}, scan({ lock: null }))).find((k) => k.k === "lock")!.tone).toBe("warn");
  });
  it("koin yang belum atau sudah lama dipindai tidak boleh jadi call", () => {
    const c = coin(); c.sc = undefined;
    expect(seen(c)).toMatchObject({ verdict: "pantau" });
    expect(seen(c).text).toContain("belum selesai dipindai");
    expect(seen(coin({}, scan({ at: now - 20 * MIN }))).verdict).toBe("pantau");
  });
  it("tanda bahaya menggugurkan koin sekuat apa pun skornya", () => {
    for (const x of [{ lock: 0 }, { ins: 82 }, { max: 40 }, { trap: true }]) expect(seen(coin({}, scan(x))).verdict).toBe("lewat");
    expect(seen({ ...coin(), burn: true }).blocks[0]).toContain("likuiditasnya habis");
    expect(seen({ ...coin(), sus: true }).verdict).toBe("lewat");
  });
  it("pembuat yang merilis 100 koin ke atas diperingatkan dan kehilangan poin, tapi tidak digugurkan", () => {
    const tone = (devMints: number | undefined, devMigrations = 0) => checks(coin({ audit: { ...raw().audit, devMints, devMigrations } }))[0].tone;
    expect([tone(1), tone(4, 2), tone(30, 6), tone(99), tone(100, 40), tone(undefined)]).toEqual(["none", "none", "none", "none", "warn", "warn"]);
    const mass = seen(coin({ audit: { ...raw().audit, devMints: 2825 } })), solo = seen(coin());
    expect(mass.blocks).toEqual([]);
    expect(solo.score - mass.score).toBe(5);
  });
  it("rapor tanda risiko memakai ciri saat dicatat dan menolak pindaian yang terlambat", () => {
    const made = (sc: Scan | undefined, end: number) => { const c = coin(); c.sc = sc; const x = newCall(c, now, "robot", 0, ""); follow(x, { ...coin({ mcap: end }), sc: undefined, up: now + 61 * MIN }); return x; };
    const a = made(scan({ ins: 60 }), 5_000), b = made(scan(), 60_000), late = made(undefined, 60_000);
    follow(late, { ...coin(), sc: scan({ at: now + 30 * MIN }) });
    expect(late.tr!.sc).toBeUndefined();
    const row = signs([a, b, late], now + 2 * HOUR).find((x) => x.label.startsWith("Dompet terhubung"))!;
    expect([row.yes, row.no]).toEqual([{ n: 1, dead: 1 }, { n: 1, dead: 0 }]);
  });
});

describe("catatan lama", () => {
  const old = (o: Partial<Call> = {}): Call => ({ ...newCall(coin(), now, "robot", 0, ""), tr: undefined, dev: undefined, ...o });
  it("riwayat pembuat diisi belakangan, sebaran pemegang tetap kosong, dan ciri asli tidak ditimpa", () => {
    const x = old(), c = { ...coin({ dev: "d", audit: { ...raw().audit, devMints: 7 } }), sc: scan() };
    expect(fillOld(x, c, now)).toBeUndefined();
    expect(x).toMatchObject({ dev: "d", tr: { made: 7, lp: true, top: null, bal: null, late: now } });
    expect(x.tr!.sc).toBeUndefined();
    const y = newCall(coin(), now, "robot", 0, ""), was = structuredClone(y.tr);
    fillOld(y, c, now);
    expect(y.tr).toEqual(was);
    expect(mergeCalls([old()], [x])[0].tr).toEqual(x.tr);
  });
  it("pembuat dari catatan lama yang likuiditasnya habis masuk daftar hitam", async () => {
    const t = Date.now(), e = new Engine({ by: "robot", kols: [] });
    vi.stubGlobal("fetch", async () => new Response(JSON.stringify([raw({ dev: "jahat" })])));
    e.seed({ calls: [old({ id: raw().id, t: t - 5 * HOUR, last: 0, up: t - HOUR })] });
    await e.stepOld();
    vi.unstubAllGlobals();
    expect(e.save().burnt).toEqual([["jahat", t - HOUR]]);
  });
  it("koin uji menambah tabel tanda risiko, tanpa menghitung koin yang sama dua kali", () => {
    const x = follow60(), p = (id: string, dead: boolean) => ({ id, made: 1, lp: false, lock: 100, ins: 0, max: 3, dead });
    const row = signs([x], now + 2 * HOUR, [p(x.id, true), p("lain", true)]).find((r) => r.label === "Tidak lewat launchpad")!;
    expect([row.yes, row.no]).toEqual([{ n: 1, dead: 1 }, { n: 1, dead: 0 }]);
    const bare = follow60();
    delete bare.tr!.sc;
    const one = signs([bare], now + 2 * HOUR, [p(bare.id, true)]).at(-1)!;
    expect([one.yes.n, one.no.n]).toEqual([1, 0]); // catatan tanpa pindaian kalah dari koin uji yang sama
    const lock = signs([x], now + 2 * HOUR, [p("lain", true)]).find((r) => r.label.startsWith("Pembuat pernah merilis 100"))!;
    expect(lock.yes.n + lock.no.n).toBe(1); // yang tanpa launchpad tidak ikut
  });
  function follow60() { const x = newCall(coin(), now, "robot", 0, ""); follow(x, { ...coin(), up: now + 61 * MIN }); return x; }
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
  const T = now / 1000, bar = (min: number, mc: number): Candle => [T + min * 60, 0, mc * 9, 0, mc / 1e9, 1];
  it("menit yang terlewat dilengkapi dari harga tutup, bukan sumbu", () => {
    const x = newCall(coin(), now, "robot", 70, ""), later = now + 8 * HOUR;
    expect(gapAt(x, now + 10 * MIN)).toBe(0);
    expect(gapAt(x, later)).toBe(60);
    expect(gapAt(x, now + 9 * HOUR)).toBe(360);
    expect(backfill(x, [bar(-5, 60_000), bar(10, 90_000), bar(55, 30_000), bar(200, 45_000)], 1e9, 360)).toBe(true);
    expect(x.m).toEqual({ 15: 90_000, 60: 30_000, 360: 45_000 });
    expect(x).toMatchObject({ peak: 90_000, low: 30_000 });
    expect(gapAt(x, now + 9 * HOUR)).toBe(0);
  });
  it("riwayat dari pool yang tidak cocok ditolak", () => {
    const x = newCall(coin(), now, "robot", 70, "");
    expect(backfill(x, [bar(-5, 600_000)], 1e9, 60)).toBe(false);
    expect(backfill(x, [bar(90, 60_000)], 1e9, 60)).toBe(false);
    expect(x.m).toEqual({});
  });
  it("catatan robot yang sudah dilengkapi sampai ke browser", () => {
    const a = newCall(coin(), now, "robot", 70, ""), b = { ...a, m: { 60: 90_000 }, f: 60 };
    expect(mergeCalls([a], [b])[0]).toMatchObject({ m: { 60: 90_000 }, f: 60 });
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

describe("mesin", () => {
  afterEach(() => vi.unstubAllGlobals());
  const answer = (fn: (url: string) => [number, unknown]) => vi.stubGlobal("fetch", async (url: string) => { const [status, body] = fn(url); return new Response(JSON.stringify(body), { status }); });
  it("pencarian menilai koin apa pun, termasuk yang sudah lewat 24 jam", async () => {
    const seen: string[] = [];
    answer((u) => { seen.push(u); return [200, [raw({ firstPool: { createdAt: new Date(Date.now() - 90 * HOUR).toISOString() } })]]; });
    const [r] = await new Engine({ by: "browser", kols: [] }).find("uji & coba");
    expect(seen[0]).toContain("search?query=uji%20%26%20coba");
    expect(r.c.s).toBe("UJI");
    expect(r.r.verdict).toBe("lewat");
    expect(r.r.parts.length).toBeGreaterThan(5);
  });
  it("pindaian bertahan saat angka harga dibaca ulang dan saat catatan robot masuk", async () => {
    const t = Date.now(), e = new Engine({ by: "browser", kols: [] }), live = raw({ firstPool: { createdAt: new Date(t - HOUR).toISOString() } });
    const mine = { ...toCoin(live, t - MIN)!, sc: scan({ at: t }) };
    e.coins.set(mine.id, mine);
    answer(() => [200, [live]]);
    await e.find("uji");
    expect(e.get(mine.id)!.sc!.at).toBe(t);
    e.seed({ coins: [{ ...toCoin(live, t + MIN)!, sc: scan({ at: t + 5 }) }] }, true);
    expect(e.get(mine.id)!.sc!.at).toBe(t + 5);
  });
  it("pembuat yang koinnya habis likuiditasnya diingat dan koin berikutnya ditolak", async () => {
    const t = Date.now(), e = new Engine({ by: "robot", kols: [] }), at = { createdAt: new Date(t - HOUR).toISOString() };
    e.coins.set("A".repeat(43), toCoin(raw({ dev: "jahat", firstPool: at }), t - MIN)!);
    answer(() => [200, [raw({ dev: "jahat", firstPool: at, mcap: undefined, liquidity: 0.01 }), raw({ id: "B".repeat(43), dev: "jahat", firstPool: at })]]);
    await e.find("uji");
    expect(e.get("B".repeat(43))!.burn).toBe(true);
    expect(e.save().burnt).toEqual([["jahat", expect.any(Number)]]);
  });
  it("koin sepi disimpan, bukan dilupakan, dan ikut tersimpan robot", () => {
    const e = new Engine({ by: "robot", kols: [] }), t = Date.now();
    const quiet = { ...coin({ stats5m: s({ numTraders: 0 }), holderCount: 80, firstPool: { createdAt: new Date(t - 5 * HOUR).toISOString() } }), up: t };
    e.coins.set(quiet.id, quiet);
    e.tick(t);
    expect(e.coins.size).toBe(0);
    expect(e.save().nap).toEqual([[quiet.id, quiet.t]]);
  });
  it("koin sepi bangun hanya kalau ramai dan nilainya cukup", () => {
    expect(awake({ txns: { m5: { buys: 9, sells: 5 } }, marketCap: 20_000 })).toBe(true);
    expect(awake({ txns: { m5: { buys: 2, sells: 1 } }, marketCap: 20_000 })).toBe(false);
    expect(awake({ txns: { m5: { buys: 90, sells: 5 } }, marketCap: 900 })).toBe(false);
  });
});
