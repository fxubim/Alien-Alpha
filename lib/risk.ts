import type { Check, Coin, Scan } from "./types";

/**
 * Batas aman. Yang "bad" menggugurkan koin, yang "warn" hanya memotong skor dan ditampilkan.
 * Tiga yang pertama soal kemampuan: selama itu benar, pembuat BISA menguras pembeli. Sisanya kebiasaan yang diukur dari catatan.
 */
export const LIMIT = { lock: 90, insider: 30, insiderWarn: 10, holder: 15, holderWarn: 8, devBal: 10, devBalWarn: 4, factory: 100 };
/** Hasil pindai lebih tua dari ini tidak boleh jadi dasar call. */
export const SCAN_OLD = 15 * 60_000;

const num = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? x : 0);
const list = (x: unknown): any[] => (Array.isArray(x) ? x : []);

/** Ringkas laporan RugCheck. null kalau laporannya belum lengkap, supaya "belum tahu" tidak terbaca "aman". */
export function toScan(r: any, now: number): Scan | null {
  const supply = num(r?.token?.supply), pools = list(r?.markets);
  if (!supply || !pools.length) return null;
  const usd = (m: any) => num(m.lp?.quoteUSD) + num(m.lp?.baseUSD);
  const main = pools.reduce((a, b) => (usd(b) > usd(a) ? b : a));
  // dompet pool dan pengunci bukan orang, jadi tidak dihitung sebagai pemegang besar
  const skip = new Set<string>();
  for (const m of pools) for (const x of [m.pubkey, m.liquidityA, m.liquidityB, m.liquidityAAccount?.owner, m.liquidityBAccount?.owner]) if (typeof x === "string") skip.add(x);
  for (const [a, k] of Object.entries<any>(r.knownAccounts ?? {})) if (k?.type === "AMM" || k?.type === "LOCKER") skip.add(a);
  const own = list(r.topHolders).filter((h) => !skip.has(h.owner) && !skip.has(h.address));
  const pct = (x: number) => Math.min(100, (100 * x) / supply);
  return {
    at: now,
    lock: typeof main.lp?.lpLockedPct === "number" ? main.lp.lpLockedPct : null,
    ins: pct(list(r.insiderNetworks).reduce((a, n) => a + num(n.currentHolding), 0)),
    net: num(r.graphInsidersDetected),
    max: Math.max(0, ...own.map((h) => num(h.pct))),
    trap: !!r.token_extensions?.permanentDelegate || !!r.token_extensions?.nonTransferable || num(r.transferFee?.pct) > 0,
    past: list(r.creatorTokens).length,
  };
}

const n = (x: number) => x.toLocaleString("id-ID", { maximumFractionDigits: x < 10 ? 1 : 0 });

/**
 * Rekam jejak pembuat. Banyaknya koin hanya jadi peringatan, bukan penggugur, karena buktinya berlawanan: di catatan lama koin milik
 * pembuat 100 koin ke atas lebih sering jatuh 80% (14 dari 17, sisanya 38 dari 79), tapi di uji maju 29 Des 2026 lebih jarang (3 dari 24, sisanya 39 dari 91).
 */
export function devCheck(c: Coin): Check {
  const k = "dev", label = "Rekam jejak pembuat", made = Math.max(c.devMints ?? 0, c.sc?.past ?? 0), grad = c.devGrad ?? 0;
  const hist = `Merilis ${n(made)} koin, ${grad ? n(grad) : "belum ada"} yang lulus ke bursa`;
  if (c.burn) return { k, label, tone: "bad", note: "Koin lain dari pembuat ini pernah terekam likuiditasnya habis" };
  if (made >= LIMIT.factory) return { k, label, tone: "warn", note: `${hist}. Pembuatnya merilis koin secara massal` };
  if (c.devMints === null) return { k, label, tone: "warn", note: "Riwayat pembuatnya belum terbaca" };
  if (made <= 1) return { k, label, tone: "none", note: "Koin pertama dari dompet ini, jadi belum ada rekam jejak" };
  return { k, label, tone: "none", note: hist };
}

/** Semua pemeriksaan keamanan, satu sumber untuk syarat wajib, skor, dan tampilan. */
export function checks(c: Coin): Check[] {
  const s = c.sc, out: Check[] = [devCheck(c)];
  const add = (k: string, label: string, tone: Check["tone"], note: string) => out.push({ k, label, tone, note });
  const step = (x: number, warn: number, bad: number): Check["tone"] => (x >= bad ? "bad" : x >= warn ? "warn" : "ok");
  if (c.devBal !== null) add("devbal", "Kepemilikan pembuat", step(c.devBal, LIMIT.devBalWarn, LIMIT.devBal), `Pembuat masih memegang ${n(c.devBal)}% koin`);
  if (c.sus) add("sus", "Penanda Jupiter", "bad", "Jupiter menandai koin ini mencurigakan");
  if (!s) { add("scan", "Pindai RugCheck", "none", "Belum dipindai, jadi belum bisa jadi call"); return out; }
  if (s.lock === null) add("lock", "Kunci likuiditas", "warn", "Status kunci likuiditas tidak terbaca");
  else add("lock", "Kunci likuiditas", s.lock < LIMIT.lock ? "bad" : "ok", s.lock < LIMIT.lock ? `Hanya ${n(s.lock)}% likuiditas yang terkunci, sisanya bisa ditarik` : `${n(s.lock)}% likuiditas terkunci`);
  add("orang", "Dompet yang saling terhubung", step(s.ins, LIMIT.insiderWarn, LIMIT.insider), s.net ? `${n(s.net)} dompet terhubung memegang ${n(s.ins)}% koin` : "Tidak ada kelompok dompet yang terdeteksi");
  add("besar", "Pemegang terbesar", step(s.max, LIMIT.holderWarn, LIMIT.holder), `Satu dompet terbesar memegang ${n(s.max)}%, di luar pool`);
  if (s.trap) add("trap", "Jebakan kontrak", "bad", "Kontraknya bisa memotong, menahan, atau mengambil koin pembeli");
  return out;
}
export const fresh = (c: Coin, now: number) => !!c.sc && now - c.sc.at <= SCAN_OLD;
