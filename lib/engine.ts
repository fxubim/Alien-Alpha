import { backfill, type Candle, fillOld, follow, gapAt, KEEP, mergeCalls, newCall } from "./calls";
import { ACTIVE, alive, analyze, DAY, FLOOR, HOUR, MIN, REF, rugged, toCoin } from "./score";
import { tradeAccounts } from "./pda";
import { SCAN_OLD, toScan } from "./risk";
import { notable, rankTrend } from "./trend";
import type { Call, Coin, Meta, Row, Saved, Smart, SrcState, State, Trade, Trend } from "./types";
import { matchTrades, netWallets, parseTrade } from "./wallets";

// Alamat pertama akan dipensiunkan Jupiter tanpa tanggal pasti, jadi alamat barunya disiapkan sebagai cadangan
const JUPS = ["https://lite-api.jup.ag/tokens/v2/", "https://api.jup.ag/tokens/v2/"];
const DEXS = "https://api.dexscreener.com/";
const GT = "https://api.geckoterminal.com/api/v2/networks/solana/";
const CG = "https://api.coingecko.com/api/v3/";
const PUMP = "wss://pumpportal.fun/api/data";
const RUG = "https://api.rugcheck.xyz/v1/tokens/";
const RPC = "https://solana.api.pocket.network";
const SOL = "So11111111111111111111111111111111111111112";
const ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
export interface Kol { name: string; address: string }
interface Path { a: string; w: string; nm: string; k: Trade["k"] }
interface Opt { by: Call["by"]; kols: Kol[]; onState?: (s: State) => void; log?: (s: string) => void }

/** Antrean satu sumber: panggilan berjarak, dan mundur sendiri saat sumbernya membatasi. */
class Source {
  state: SrcState = { ok: 0, err: null };
  private gate: Promise<unknown> = Promise.resolve();
  private wait = 0;
  constructor(public name: string, private gap: number, private back = 5_000, private sparse = false) {}
  call<T>(url: string, init?: RequestInit): Promise<T> {
    const run = this.gate.then(async () => {
      try {
        const r = await fetch(url, { ...init, signal: AbortSignal.timeout(15_000) });
        if (r.status === 429) throw new Error(`${this.name} dibatasi sementara`);
        if (this.sparse && (r.status === 400 || r.status === 404)) { // koin ini belum punya laporan, layanannya sendiri sehat
          this.state = { ok: Date.now(), err: null };
          this.wait = 0;
          return null as T;
        }
        if (!r.ok) throw new Error(`${this.name} menjawab ${r.status}`);
        const j = (await r.json()) as T;
        this.state = { ok: Date.now(), err: null };
        this.wait = 0;
        return j;
      } catch (e) {
        this.wait = Math.min(60_000, this.wait ? this.wait * 2 : this.back);
        this.state = { ...this.state, err: (e as Error).name === "TimeoutError" ? "tidak menjawab" : (e as Error).message };
        throw e;
      }
    });
    this.gate = run.catch(() => {}).then(() => sleep(this.gap + this.wait));
    return run;
  }
}

/** Seberapa sering sebuah koin perlu dibaca ulang. null = sudah mati, buang. */
export function every(c: Coin, now: number, kept: boolean): number | null {
  const age = now - c.t;
  if (kept) return c.m5.tr >= 5 ? 45_000 : 2 * MIN;
  if (age > DAY) return null;
  if (age < 45 * MIN) return c.chk && c.m5.tr < 3 && age > 6 * MIN ? 12 * MIN : age < 10 * MIN ? 2 * MIN : c.m5.tr >= 8 ? MIN : 5 * MIN;
  if (c.m5.tr >= 8) return MIN;
  if (c.m5.tr >= 2 || c.h >= 100) return 6 * MIN;
  return age > 3 * HOUR || c.mc < FLOOR ? null : 20 * MIN;
}

/** Pasangan DexScreener yang cukup ramai untuk membangunkan koin sepi. */
export const awake = (p: any) => (p?.txns?.m5?.buys ?? 0) + (p?.txns?.m5?.sells ?? 0) >= 12 && (p.marketCap ?? p.fdv ?? 0) >= FLOOR;

export class Engine {
  coins = new Map<string, Coin>(); // koin di bawah 24 jam
  ref = new Map<string, Coin>(); // koin lain yang disebut dompet atau daftar trending
  calls: Call[] = [];
  control: Call[] = [];
  trades = new Map<string, Trade>();
  smart: Smart[] = [];
  trend: Trend[] = [];
  metas: Meta[] = [];
  hours: Saved["hours"] = {};
  since = Date.now();
  robotAt: number | null = null;
  day: State["day"] = null;
  solUsd = 0;

  private nap = new Map<string, { t: number; up: number }>(); // koin sepi di bawah 24 jam, dijaga lewat DexScreener
  private pins: string[] = []; // koin yang sedang dibuka pengunjung
  private jupHost = 0;
  private jupBad = 0;
  private started = Date.now();
  private born: number[] = [];
  private wanted = new Set<string>();
  private asked = new Map<string, number>();
  private lists: Record<string, string[]> = {};
  private watch = new Map<string, number>();
  private cgMap = new Map<string, string | null>();
  private pools = new Map<string, string | null>();
  private lastSig = new Map<string, string>();
  private lastRead = new Map<string, number>();
  private active = new Map<string, number>();
  private pending: { sig: string; t: number; p: Path; n: number }[] = [];
  private flip = false;
  private kolPaths: Path[];
  private kolSet: Set<string>;
  private lastGt = new Map<string, number>();
  private stopped = false;
  private ws?: WebSocket;
  private jup = new Source("Jupiter", 2_900, 1_500); // diukur 28 Des 2026: 2,15 detik terlalu rapat, 12 jawaban per menit. Sekitar 3 detik memberi 16
  private dex = new Source("DexScreener", 1_100);
  private gt = new Source("GeckoTerminal", 10_000);
  private cg = new Source("CoinGecko", 9_000);
  private rpc = new Source("Node Solana", 1_050);
  private pump = new Source("PumpPortal", 0);
  private rug = new Source("RugCheck", 4_100, 5_000, true); // batasnya 15 panggilan per menit
  private burnt = new Map<string, number>(); // pembuat yang koinnya pernah habis likuiditasnya
  private scanned = new Map<string, number>(); // kapan terakhir diminta, juga kalau gagal

  constructor(private o: Opt) {
    this.kolSet = new Set(o.kols.map((k) => k.address));
    this.kolPaths = o.kols.flatMap((k) => tradeAccounts(k.address).map((a) => ({ a, w: k.address, nm: k.name, k: "kol" as const })));
  }

  /** Isi awal dari catatan robot atau simpanan browser. Boleh dipanggil berulang. */
  seed(s: Partial<Saved>, robot = false) {
    const now = Date.now();
    for (const c of [...(s.coins ?? []), ...(s.ref ?? [])]) this.share(c);
    for (const c of s.coins ?? []) if (now - c.t < DAY && (this.coins.get(c.id)?.up ?? 0) < c.up) this.coins.set(c.id, c);
    for (const c of s.ref ?? []) if (!this.coins.has(c.id) && (this.ref.get(c.id)?.up ?? 0) < c.up) this.ref.set(c.id, c);
    for (const [dev, t] of s.burnt ?? []) this.burnt.set(dev, Math.max(t, this.burnt.get(dev) ?? 0));
    this.calls = mergeCalls(this.calls, s.calls ?? []).filter((x) => now - x.t < KEEP);
    this.control = mergeCalls(this.control, s.control ?? []).filter((x) => now - x.t < KEEP);
    for (const [id, t] of s.nap ?? []) if (now - t < DAY && !this.coins.has(id)) this.nap.set(id, { t, up: 0 });
    for (const [id, n] of s.watch ?? []) this.watch.set(id, n);
    for (const [k, v] of Object.entries(s.lists ?? {})) if (robot || !this.lists[k]) this.lists[k] = v;
    for (const t of s.trades ?? []) if (now - t.t < 2 * DAY) this.trades.set(t.id + t.w, t);
    if (s.smart?.length) this.smart = s.smart;
    if (s.trend?.length && (!this.trend.length || (robot && Object.keys(this.lists).length < 4))) this.trend = s.trend;
    if (!this.metas.length && s.metas) this.metas = s.metas;
    if (robot) {
      this.robotAt = s.at ?? null;
      const h = Object.entries(s.hours ?? {}).filter(([k]) => now - Number(k) * HOUR < DAY);
      this.day = h.length ? { born: h.reduce((a, [, x]) => a + x[0], 0), checked: h.reduce((a, [, x]) => a + x[1], 0) } : null;
    } else if (s.hours) { this.hours = s.hours; this.since = s.since ?? this.since; }
  }

  /** Pindaian terbaru menang, dari mana pun datangnya. Angka harga dan pindaian datang terpisah. */
  private share(c: Coin) {
    const o = this.get(c.id);
    if (!o) return;
    if ((o.sc?.at ?? 0) > (c.sc?.at ?? 0)) c.sc = o.sc;
    else if (c.sc) o.sc = c.sc;
  }

  start() {
    this.listen();
    this.loop(() => this.stepJup(), 100);
    this.loop(() => this.stepTrend(), 60_000);
    this.loop(() => this.stepCg(), 5 * MIN);
    this.loop(() => this.stepWallet(), 200);
    this.loop(() => this.stepGt(), 200);
    this.loop(() => this.stepNap(), 200);
    this.loop(() => this.stepRug(), 200);
    if (this.o.by === "robot") { this.loop(() => this.stepFill(), 5_000); this.loop(() => this.stepOld(), 10 * MIN); }
    this.loop(async () => this.publish(), 2_000);
  }
  stop() {
    this.stopped = true;
    this.ws?.close();
  }
  private async loop(fn: () => Promise<unknown>, gap: number) {
    while (!this.stopped) {
      try { await fn(); } catch (e) { this.o.log?.((e as Error).message); await sleep(1_000); }
      await sleep(gap);
    }
  }

  /** Robot baru saja mencatat, jadi browser tidak perlu memanggil sumber yang batasnya ketat. */
  private covered = () => this.o.by === "browser" && this.robotAt !== null && Date.now() - this.robotAt < 25 * MIN;

  /* ---------- kelahiran koin, langsung ---------- */
  private listen(retry = 2_000) {
    if (this.stopped || typeof WebSocket === "undefined") return;
    const ws = (this.ws = new WebSocket(PUMP));
    let next = retry, last = Date.now();
    const dog = setInterval(() => { if (Date.now() - last > 60_000) ws.close(); }, 15_000); // sambungan diam = putus
    ws.onopen = () => { for (const method of ["subscribeNewToken", "subscribeMigration"]) ws.send(JSON.stringify({ method })); };
    ws.onmessage = (e) => {
      last = Date.now();
      let m: any;
      try { m = JSON.parse(String(e.data)); } catch { return; }
      if (!ADDR.test(m?.mint ?? "")) return;
      next = 2_000;
      this.pump.state = { ok: last, err: null };
      if (m.txType === "create") this.birth(m, last);
      else this.wanted.add(m.mint); // baru lulus dari bonding curve: baca sekarang juga
    };
    ws.onclose = () => {
      clearInterval(dog);
      if (this.stopped) return;
      this.pump.state = { ...this.pump.state, err: "terputus, menyambung lagi" };
      setTimeout(() => this.listen(Math.min(60_000, next * 2)), next);
    };
    ws.onerror = () => ws.close();
  }
  private birth(m: any, now: number) {
    if (this.coins.has(m.mint)) return;
    const c = toCoin({ id: m.mint, name: m.name, symbol: m.symbol, createdAt: new Date(now).toISOString(), launchpad: "pump.fun", dev: m.traderPublicKey, mcap: (m.marketCapSol ?? 0) * this.solUsd }, now);
    if (c) this.coins.set(c.id, c);
    this.countBirth(now);
  }
  private countBirth(now: number) {
    this.born.push(now);
    this.hour(now)[0]++;
  }
  private hour(now: number) {
    return (this.hours[Math.floor(now / HOUR)] ??= [0, 0]);
  }

  /* ---------- Jupiter: angka tiap koin ---------- */
  private async tokens(path: string): Promise<unknown> {
    try {
      const j = await this.jup.call(JUPS[this.jupHost] + path);
      this.jupBad = 0;
      return j;
    } catch (e) {
      if (!/dibatasi/.test((e as Error).message) && ++this.jupBad >= 4) { this.jupBad = 0; this.jupHost = (this.jupHost + 1) % JUPS.length; }
      throw e;
    }
  }
  private take(raw: unknown, now = Date.now()): string[] {
    const ids: string[] = [];
    for (const t of Array.isArray(raw) ? raw : []) {
      const old = this.coins.get(t?.id);
      const c = toCoin(t, now, (old?.chk ?? 0) + 1);
      if (!c) continue;
      this.share(c);
      if (c.dev && old && old.liq >= 1_000 && rugged(c)) this.burnt.set(c.dev, now);
      if (c.dev && this.burnt.has(c.dev)) c.burn = true;
      if (c.id === SOL) this.solUsd = c.p;
      ids.push(c.id);
      if (now - c.t > DAY) { this.ref.set(c.id, c); this.coins.delete(c.id); continue; }
      if (!old && now - c.t < 3 * MIN) this.countBirth(now);
      if (!old?.chk) this.hour(now)[1]++;
      this.coins.set(c.id, c);
      this.nap.delete(c.id);
    }
    return ids;
  }
  private turn = 0;
  private readonly tops: [string, number, string?][] = [
    ["toptrending/5m", 70_000, "jup5"], ["toptrending/1h", 100_000, "jup1"], ["toptraded/5m", 90_000], ["toptraded/1h", 3 * MIN],
    ["toporganicscore/5m", 2 * MIN], ["toporganicscore/1h", 4 * MIN], ["toptraded/6h", 8 * MIN], ["toporganicscore/6h", 9 * MIN], ["toptrending/6h", 9 * MIN], ["toptraded/24h", 12 * MIN],
  ];
  private async stepJup() {
    const now = Date.now(), last = (k: string) => this.asked.get(k) ?? 0;
    if (!this.solUsd) { this.take(await this.tokens(`search?query=${SOL}`)); return; }
    if (now - last("recent") > 25_000) { // kelahiran pump.fun sudah datang langsung, daftar ini untuk launchpad lain
      this.asked.set("recent", now);
      this.take(await this.tokens("recent"));
      return;
    }
    // selang-seling antara daftar teratas dan pembacaan ulang supaya koin yang sudah dipantau tidak kelaparan
    if (this.turn++ % 2 === 0) {
      const due = this.tops.map((x) => [x, (now - last(x[0])) / x[1]] as const).filter((x) => x[1] >= 1).sort((a, b) => b[1] - a[1])[0];
      if (due) {
        const [path, , list] = due[0];
        this.asked.set(path, now);
        const ids = this.take(await this.tokens(`${path}?limit=100`));
        if (list) { this.lists[list] = ids.filter((id) => { const c = this.get(id); return c && notable(c); }); this.rank(); }
        return;
      }
    }
    const ids = [...this.wanted].slice(0, 60), pick = new Set(ids), kept = this.kept(now);
    const due: [string, number][] = [];
    for (const c of this.coins.values()) {
      const e = every(c, now, kept.has(c.id));
      if (e !== null && !pick.has(c.id) && !(c.chk === 0 && now - c.t < 75_000)) due.push([c.id, (now - c.up) / e]);
    }
    for (const id of kept) { const c = this.ref.get(id); if (c && !pick.has(id)) due.push([id, (now - c.up) / (this.pins.includes(id) ? 30_000 : 3 * MIN)]); }
    for (const [id, d] of due.sort((a, b) => b[1] - a[1])) { if (d < 1 || pick.size >= 100) break; pick.add(id); }
    if (!pick.size) return void (await sleep(500));
    const got = new Set(this.take(await this.tokens(`search?query=${[...pick].join(",")}`)));
    for (const id of pick) this.wanted.delete(id); // baru dicoret setelah dijawab, supaya panggilan yang gagal tidak menghilangkan koin
    // tidak dijawab: jangan ditanya terus, dan jangan biarkan angka lamanya terbaca segar
    for (const id of pick) if (!got.has(id)) { const c = this.coins.get(id); if (c) { c.up = now; c.chk++; c.m5 = { ...c.m5, tr: 0 }; } }
  }
  get = (id: string) => this.coins.get(id) ?? this.ref.get(id);
  /** Koin yang hasil call-nya masih dicatat atau disebut dompet dan daftar trending. */
  private kept(now: number) {
    const s = new Set<string>(this.pins);
    for (const x of [...this.calls, ...this.control]) if (now - x.t < DAY) s.add(x.id);
    for (const x of this.trend.slice(0, 60)) s.add(x.id);
    for (const x of this.trades.values()) if (now - x.t < 3 * HOUR) s.add(x.mint);
    return s;
  }

  /* ---------- pencarian ---------- */
  /** Cari koin Solana mana pun menurut nama, simbol, atau alamat, lalu nilai dengan aturan yang sama. */
  async find(q: string): Promise<Row[]> {
    const ids = this.take(await this.tokens(`search?query=${encodeURIComponent(q.trim().slice(0, 60))}`));
    const now = Date.now(), net = netWallets([...this.trades.values()], now - 6 * HOUR);
    return ids.slice(0, 20).flatMap((id) => { const c = this.get(id), w = net.get(id) ?? { kol: 0, smart: 0 }; return c ? [{ c, r: analyze(c, now, w), ...w }] : []; });
  }
  pin(id: string) {
    if (!ADDR.test(id)) return;
    this.pins = [id, ...this.pins.filter((x) => x !== id)].slice(0, 10);
    if (!this.get(id)) this.wanted.add(id);
  }

  /* ---------- koin sepi ---------- */
  /** DexScreener menjawab 30 koin sekali panggil, jadi koin yang sepi tetap dijaga tanpa memakan jatah Jupiter. */
  private async stepNap() {
    const now = Date.now(), rest = (this.o.by === "robot" ? 3 : 5) * MIN;
    const ids = [...this.nap].filter(([, x]) => now - x.up > rest).sort((a, b) => a[1].up - b[1].up).slice(0, 30).map(([id]) => id);
    if (ids.length < 30 && !ids.some((id) => now - this.nap.get(id)!.up > 2 * rest)) return void (await sleep(3_000));
    for (const id of ids) this.nap.get(id)!.up = now;
    for (const p of await this.dex.call<any[]>(`${DEXS}tokens/v1/solana/${ids.join(",")}`)) if (awake(p) && this.nap.has(p.baseToken?.address)) this.wanted.add(p.baseToken.address);
  }

  /* ---------- keamanan ---------- */
  /** Pindai calon call lebih dulu, lalu koin yang sedang dibuka, lalu koin pembanding yang baru dicatat. */
  private async stepRug() {
    const now = Date.now(), old = (id: string) => now - (this.scanned.get(id) ?? 0) > 60_000 && now - (this.get(id)?.sc?.at ?? 0) > SCAN_OLD / 2;
    const rows = this.rows(now).filter((x) => x.r.verdict !== "lewat").map((x) => x.c.id);
    const twins = [...this.calls, ...this.control].filter((x) => x.tr && !x.tr.sc && now - x.t < 9 * MIN).map((x) => x.id);
    const id = [...twins.slice(0, 1), ...rows.slice(0, 5), ...this.pins.slice(0, 2), ...twins, ...rows.slice(0, 40)].find(old);
    if (!id) return void (await sleep(1_500));
    this.scanned.set(id, now);
    const sc = toScan(await this.rug.call(`${RUG}${id}/report`), Date.now()), c = this.get(id);
    if (sc && c) c.sc = sc;
  }

  /* ---------- trending ---------- */
  private rank() {
    if (this.trend.length && Object.keys(this.lists).length < 3) return; // daftar tersimpan lebih baik daripada satu daftar yang baru masuk
    this.trend = rankTrend(this.lists, this.watch).slice(0, 100);
    for (const x of this.trend) if (!this.get(x.id)) this.wanted.add(x.id);
  }
  private async stepTrend() {
    const jobs = [
      this.dex.call<any[]>(`${DEXS}token-boosts/top/v1`).then((a) => { this.lists.boost = a.filter((x) => x.chainId === "solana").map((x) => x.tokenAddress); }),
      this.dex.call<any[]>(`${DEXS}token-profiles/latest/v1`).then((a) => { for (const x of a) if (x.chainId === "solana" && ADDR.test(x.tokenAddress) && !this.get(x.tokenAddress)) this.wanted.add(x.tokenAddress); }),
      this.dex.call<any[]>(`${DEXS}metas/trending/v1`).then((a) => { this.metas = a.slice(0, 16).map((m) => ({ name: m.name, mc: m.marketCap, vol: m.volume, n: m.tokenCount, h1: m.marketCapChange?.h1 ?? 0, h24: m.marketCapChange?.h24 ?? 0 })); }),
      this.covered() ? null : this.gt.call<any>(`${GT}trending_pools?duration=1h&include=base_token`).then((j) => {
        const id = (p: any) => String(p.relationships?.base_token?.data?.id ?? "").replace(/^solana_/, "");
        for (const p of j.data ?? []) if (ADDR.test(id(p))) this.pools.set(id(p), p.attributes.address);
        this.lists.gt = (j.data ?? []).map(id).filter((x: string) => ADDR.test(x));
      }),
    ];
    await Promise.allSettled(jobs);
    this.rank();
  }
  private async stepCg() {
    if (this.covered()) return;
    const j = await this.cg.call<any>(`${CG}search/trending`);
    const found: string[] = [];
    for (const { item } of j.coins ?? []) {
      if (!this.cgMap.has(item.id)) {
        try {
          const d = await this.cg.call<any>(`${CG}coins/${encodeURIComponent(item.id)}?localization=false&tickers=false&market_data=false&community_data=false&developer_data=false`);
          const a = d.platforms?.solana || null;
          this.cgMap.set(item.id, a);
          if (a && d.watchlist_portfolio_users) this.watch.set(a, d.watchlist_portfolio_users);
        } catch { continue; } // dicoba lagi putaran berikutnya
      }
      const a = this.cgMap.get(item.id);
      if (a) found.push(a);
    }
    this.lists.cg = found;
    this.rank();
  }

  /* ---------- KOL dan smart wallet ---------- */
  private known() {
    const m = new Map<string, { nm: string; k: Trade["k"] }>();
    for (const s of this.smart) m.set(s.w, { nm: `${s.w.slice(0, 4)}…${s.w.slice(-4)}`, k: "smart" });
    for (const k of this.o.kols) m.set(k.address, { nm: k.name, k: "kol" });
    return m;
  }
  private node = <T,>(method: string, params: unknown[]) =>
    this.rpc.call<any>(RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) }).then((j) => {
      if (j.error) throw new Error(j.error.message ?? "node error");
      return j.result as T;
    });
  private paths(): Path[] {
    // KOL dibaca lewat alamat pendamping, karena alamat utamanya dibanjiri ribuan kiriman spam
    const out: Path[] = this.kolPaths.slice();
    for (const x of this.smart) if (!this.kolSet.has(x.w)) out.push({ a: x.w, w: x.w, nm: `${x.w.slice(0, 4)}…${x.w.slice(-4)}`, k: "smart" });
    return out;
  }
  private async stepWallet() {
    if (!this.solUsd) return void (await sleep(1_000));
    const now = Date.now();
    // dompet yang baru aktif dibaca paling sering, yang lama diam cukup sesekali
    const gap = (p: Path) => { const q = now - (this.active.get(p.a) ?? 0); return (q < 2 * HOUR ? 1.5 : q < DAY ? 5 : 15) * MIN * (p.k === "kol" ? 1 : 2); };
    const due = this.paths().map((p) => [p, this.lastRead.has(p.a) ? (now - this.lastRead.get(p.a)!) / gap(p) : p.k === "kol" ? 1e6 : 1e5] as const).filter((x) => x[1] >= 1).sort((x, y) => y[1] - x[1])[0];
    if (this.pending.length && (this.flip = !this.flip || !due)) return this.readTx();
    if (!due) return void (await sleep(1_000));
    const p = due[0], until = this.lastSig.get(p.a);
    this.lastRead.set(p.a, now);
    const sigs = await this.node<any[]>("getSignaturesForAddress", [p.a, { limit: 20, ...(until ? { until } : {}) }]).catch((e) => { this.lastRead.set(p.a, now - gap(p) + 20_000); throw e; });
    if (!sigs?.length) return;
    this.lastSig.set(p.a, sigs[0].signature);
    this.active.set(p.a, sigs[0].blockTime * 1000);
    for (const x of sigs) if (!x.err && now - x.blockTime * 1000 < DAY && !this.trades.has(x.signature + p.w) && !this.pending.some((q) => q.sig === x.signature)) this.pending.push({ sig: x.signature, t: x.blockTime, p, n: 0 });
    this.pending = this.pending.sort((x, y) => y.t - x.t).slice(0, 400);
  }
  private async readTx() {
    const x = this.pending.shift()!;
    try {
      const tx = await this.node<any>("getTransaction", [x.sig, { encoding: "jsonParsed", maxSupportedTransactionVersion: 1, commitment: "confirmed" }]);
      const r = tx && parseTrade(tx, x.p.w, this.solUsd);
      if (r) this.addTrade({ id: x.sig, w: x.p.w, nm: x.p.nm, k: x.p.k, ...r });
    } catch { if (x.n++ < 2) this.pending.push(x); } // node sedang sibuk: coba lagi nanti
  }
  private addTrade(t: Trade) {
    this.trades.set(t.id + t.w, t);
    if (!this.get(t.mint)) this.wanted.add(t.mint);
  }
  /** Transaksi terakhir koin yang sedang dinilai, untuk menangkap dompet dikenal yang belum terbaca dari alamatnya. */
  private async stepGt() {
    if (this.covered()) return void (await sleep(30_000));
    const now = Date.now();
    const rows = this.rows(now).filter((x) => x.r.verdict !== "lewat").slice(0, 14).map((x) => x.c.id);
    const mints = [...new Set([...rows, ...this.trend.slice(0, 14).map((x) => x.id)])].filter((id) => now - (this.lastGt.get(id) ?? 0) > 100_000);
    const mint = mints.sort((a, b) => (this.lastGt.get(a) ?? 0) - (this.lastGt.get(b) ?? 0))[0];
    if (!mint) return void (await sleep(2_000));
    if (!this.pools.get(mint)) {
      const need = [mint, ...mints.filter((m) => m !== mint && !this.pools.has(m))].slice(0, 30);
      const a = await this.dex.call<any[]>(`${DEXS}tokens/v1/solana/${need.join(",")}`);
      for (const p of a.sort((x, y) => (y.volume?.h1 ?? 0) - (x.volume?.h1 ?? 0))) if (!this.pools.get(p.baseToken?.address)) this.pools.set(p.baseToken.address, p.pairAddress);
      if (!this.pools.get(mint)) this.lastGt.set(mint, now + 5 * MIN); // belum terdaftar, coba lagi nanti
      return;
    }
    this.lastGt.set(mint, now);
    const j = await this.gt.call<any>(`${GT}pools/${this.pools.get(mint)}/trades?trade_volume_in_usd_greater_than=20`);
    for (const t of matchTrades(j.data, mint, this.known())) if (!this.trades.has(t.id + t.w)) this.addTrade(t);
  }

  /** Isi riwayat pembuat pada catatan lama, lalu ingat pembuat yang koinnya sudah terekam habis. */
  async stepOld() {
    const old = [...this.calls, ...this.control].filter((x) => !x.tr).slice(0, 100);
    if (!old.length) return;
    const raw = await this.tokens(`search?query=${old.map((x) => x.id).join(",")}`), now = Date.now();
    const by = new Map((Array.isArray(raw) ? raw : []).map((t) => [t?.id, toCoin(t, now)] as const));
    for (const x of old) {
      const c = by.get(x.id), dev = c && fillOld(x, c, now);
      if (dev) this.burnt.set(dev, Math.max(x.up, this.burnt.get(dev) ?? 0));
    }
    this.o.log?.(`catatan lama dilengkapi: ${old.filter((x) => x.tr).length} dari ${old.length}`);
  }

  /** Lengkapi menit yang terlewat saat robot tidak jalan, dari riwayat harga GeckoTerminal. */
  private async stepFill() {
    const now = Date.now(), x = [...this.calls, ...this.control].find((c) => gapAt(c, now) > 0);
    if (!x) return void (await sleep(30_000));
    const upTo = gapAt(x, now);
    if (!this.pools.has(x.id)) {
      const a = await this.dex.call<any[]>(`${DEXS}tokens/v1/solana/${x.id}`);
      this.pools.set(x.id, a.sort((p, q) => (q.volume?.h24 ?? 0) - (p.volume?.h24 ?? 0))[0]?.pairAddress ?? null);
    }
    const pool = this.pools.get(x.id);
    if (!pool) { x.f = upTo; return; }
    let list: Candle[] = [];
    try {
      const end = Math.floor(Math.min(now, x.t + DAY + 30 * MIN) / 1000);
      list = (await this.gt.call<any>(`${GT}pools/${pool}/ohlcv/minute?aggregate=5&limit=320&before_timestamp=${end}`)).data?.attributes?.ohlcv_list ?? [];
    } catch (e) { if (!/menjawab 4/.test((e as Error).message)) throw e; } // pool tidak dikenal: jangan ditanya terus
    x.f = upTo;
    const c = this.get(x.id), supply = c && c.p > 0 && !rugged(c) ? c.mc / c.p : 1e9;
    this.o.log?.(`lengkapi ${x.s}: ${backfill(x, list, supply, upTo) ? "terisi" : "riwayat tidak cocok"}`);
  }

  /* ---------- nilai, call, terbitkan ---------- */
  rows(now: number): Row[] {
    const net = netWallets([...this.trades.values()], now - 6 * HOUR), out: Row[] = [];
    for (const c of this.coins.values()) {
      if (!alive(c, now) || now - c.up > 5 * MIN) continue;
      const w = net.get(c.id) ?? { kol: 0, smart: 0 };
      out.push({ c, r: analyze(c, now, w), ...w });
    }
    const v = { call: 2, pantau: 1, lewat: 0 };
    return out.sort((a, b) => v[b.r.verdict] - v[a.r.verdict] || b.r.score - a.r.score);
  }
  private track(rows: Row[], now: number) {
    const all = [...this.calls, ...this.control];
    const had = new Set(all.map((x) => x.id));
    for (const { c, r } of rows) {
      if (r.verdict !== "call" || had.has(c.id) || now - c.up > 2 * MIN) continue;
      had.add(c.id);
      this.calls.unshift(newCall(c, now, this.o.by, r.score, r.text));
      this.o.log?.(`CALL ${c.s} mc ${Math.round(c.mc)} skor ${r.score}`);
      // pembanding: koin acak yang sama-sama hidup tapi tidak dipilih
      const pool = rows.filter((x) => x.r.verdict !== "call" && x.c.m5.tr >= ACTIVE && !had.has(x.c.id));
      const twin = pool[Math.floor(Math.random() * pool.length)]?.c;
      if (twin) { had.add(twin.id); this.control.unshift(newCall(twin, now, this.o.by, 0, "")); }
    }
    for (const x of all) follow(x, this.get(x.id));
    this.calls = this.calls.filter((x) => now - x.t < KEEP);
    this.control = this.control.filter((x) => now - x.t < KEEP);
  }
  private prune(now: number) {
    const kept = this.kept(now);
    for (const [id, x] of this.nap) if (now - x.t > DAY) this.nap.delete(id);
    for (const c of this.coins.values()) {
      if (now - c.t > DAY && kept.has(c.id)) this.ref.set(c.id, c);
      if (now - c.t > DAY) this.coins.delete(c.id);
      else if (every(c, now, kept.has(c.id)) === null) {
        this.coins.delete(c.id);
        if (c.h >= 60 && c.liq >= 1_000) this.nap.set(c.id, { t: c.t, up: now }); // pernah punya peminat: jaga, siapa tahu bangun lagi
      }
    }
    if (this.nap.size > 5_000) for (const [id] of [...this.nap].sort((a, b) => a[1].t - b[1].t).slice(0, this.nap.size - 5_000)) this.nap.delete(id);
    const used = new Set([...this.trades.values()].map((t) => t.mint));
    for (const c of this.ref.values()) if (!kept.has(c.id) && !used.has(c.id) && now - c.up > HOUR) this.ref.delete(c.id);
    for (const [k, t] of this.trades) if (now - t.t > 2 * DAY) this.trades.delete(k);
    for (const [k, t] of this.scanned) if (now - t > HOUR) this.scanned.delete(k);
    for (const [k, t] of this.burnt) if (now - t > 30 * DAY) this.burnt.delete(k);
    this.born = this.born.filter((t) => now - t < 5 * MIN);
    for (const k of Object.keys(this.hours)) if (now - Number(k) * HOUR > 2 * DAY) delete this.hours[k];
  }
  tick(now = Date.now()): Row[] {
    this.prune(now);
    const rows = this.rows(now);
    this.track(rows, now);
    return rows;
  }
  private publish() {
    const now = Date.now(), rows = this.tick(now);
    if (!this.o.onState) return;
    const score = new Map(rows.map((x) => [x.c.id, x.r.score]));
    const trades = [...this.trades.values()].sort((a, b) => b.t - a.t).slice(0, 400);
    const coins: Record<string, Coin> = {};
    for (const id of [...this.pins, ...this.calls.map((x) => x.id), ...trades.map((x) => x.mint), ...this.trend.map((x) => x.id)]) { const c = this.get(id); if (c) coins[id] = c; }
    const span = Math.min(5 * MIN, now - this.started) / MIN;
    this.o.onState({
      now, started: this.started, solUsd: this.solUsd,
      src: Object.fromEntries([this.jup, this.pump, this.rug, this.dex, this.gt, this.cg, this.rpc].map((s) => [s.name, s.state])),
      funnel: {
        seen: this.coins.size + this.nap.size, read: [...this.coins.values()].filter((c) => c.chk > 0).length, busy: rows.length, safe: rows.filter((x) => !x.r.blocks.length).length,
        call: rows.filter((x) => x.r.verdict === "call").length, perMin: span > 0.7 ? this.born.length / span : null,
      },
      day: this.day,
      dots: [...this.coins.values()].filter((c) => c.mc > 2_000 && c.mc < 3 * REF && now - c.up < 20 * MIN).sort((a, b) => b.m5.tr - a.m5.tr).slice(0, 700).map((c) => [c.id, c.t, c.mc, c.m5.tr, score.get(c.id) ?? 0]),
      rows: rows.slice(0, 150), calls: this.calls.slice(0, 200), control: this.control.slice(0, 200), trades, coins, trend: this.trend, metas: this.metas,
      smart: this.smart.length, robotAt: this.robotAt,
    });
  }
  save(): Saved {
    const now = Date.now(), kept = this.kept(now);
    const live = [...this.coins.values()].filter((c) => kept.has(c.id) || c.m5.tr >= 3 || now - c.t < 8 * MIN).sort((a, b) => b.m5.tr - a.m5.tr).slice(0, 700);
    return {
      v: 1, at: now, since: this.since, coins: live, ref: [...this.ref.values()].filter((c) => kept.has(c.id) || [...this.trades.values()].some((t) => t.mint === c.id)).slice(0, 400),
      calls: this.calls.slice(0, 500), control: this.control.slice(0, 500), trades: [...this.trades.values()].sort((a, b) => b.t - a.t).slice(0, 1500),
      smart: this.smart, trend: this.trend, metas: this.metas, hours: this.hours,
      burnt: [...this.burnt].sort((a, b) => b[1] - a[1]).slice(0, 1_000),
      nap: [...this.nap].slice(-1500).map(([id, x]) => [id, x.t]),
      lists: Object.fromEntries(["gt", "cg"].filter((k) => this.lists[k]).map((k) => [k, this.lists[k]])), watch: [...this.watch],
    };
  }
}
