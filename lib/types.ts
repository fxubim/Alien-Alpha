/** Angka satu jendela waktu (5 menit atau 1 jam) dari Jupiter. */
export interface Win {
  pc: number; // perubahan harga %
  hc: number; // perubahan jumlah pemegang %
  bv: number; // volume beli $
  sv: number; // volume jual $
  nb: number; // jumlah transaksi beli
  ns: number; // jumlah transaksi jual
  tr: number; // trader unik
  ob: number; // pembeli organik
  net: number; // pembeli bersih
}

export interface Coin {
  id: string;
  n: string;
  s: string;
  ic?: string;
  t: number; // waktu pool pertama dibuat, ms
  lp?: string; // tempat rilis
  grad: boolean; // sudah lulus dari bonding curve
  dev?: string;
  mc: number;
  p: number;
  liq: number;
  h: number; // pemegang
  top: number | null; // % dikuasai pemegang terbesar
  mintOff: boolean;
  freezeOff: boolean;
  devMints: number | null; // koin yang pernah dibuat pembuatnya
  devGrad?: number; // di antaranya, yang lulus ke bursa
  devBal: number | null; // % yang masih dipegang pembuatnya
  sus?: boolean; // ditandai mencurigakan oleh Jupiter
  burn?: boolean; // koin lain dari pembuat ini pernah terekam likuiditasnya habis
  sc?: Scan; // hasil pindai RugCheck terakhir
  org: number; // skor organik Jupiter 0-100
  tw?: string;
  web?: string;
  tg?: string;
  m5: Win;
  h1: Win;
  v24: number;
  pc24: number;
  tags: string[];
  up: number; // terakhir dibaca, ms
  chk: number; // sudah berapa kali diperiksa
}

/** Ringkasan laporan RugCheck. */
export interface Scan {
  at: number;
  lock: number | null; // % likuiditas pool utama yang terkunci
  ins: number; // % koin di kelompok dompet yang saling terhubung
  net: number; // jumlah dompetnya
  max: number; // % dipegang satu dompet terbesar di luar pool
  trap: boolean; // kontrak bisa memotong, menahan, atau mengambil koin
  past: number; // koin lain pembuat yang dikenal RugCheck
}
/** Satu pemeriksaan keamanan. none = belum bisa dinilai. */
export interface Check { k: string; label: string; tone: "ok" | "warn" | "bad" | "none"; note: string }

export interface Part { k: string; label: string; got: number; max: number; note: string }
export type Verdict = "call" | "pantau" | "lewat";
export interface Report {
  score: number;
  verdict: Verdict;
  parts: Part[];
  blocks: string[]; // syarat wajib yang gagal
  risks: string[]; // hal yang perlu diwaspadai, tidak menggugurkan
  checks: Check[]; // pemeriksaan pembuat dan keamanan, termasuk yang lolos
  text: string;
}

export interface Call {
  id: string;
  s: string;
  n: string;
  ic?: string;
  t: number;
  born: number;
  by: "robot" | "browser";
  mc0: number;
  sc: number;
  text: string;
  peak: number;
  low: number;
  last: number;
  up: number;
  m: Record<string, number>; // market cap pada menit ke-15, 60, 360, 1440
  rv: number; // versi aturan saat call dibuat
  hit: number | null; // kapan menyentuh $1M
  dev?: string;
  /** late = riwayat pembuatnya baru diisi belakangan, pada waktu itu. */
  /** Ciri risiko saat dicatat, untuk menguji belakangan tanda mana yang benar-benar membedakan hasil. */
  tr?: { made: number | null; grad: number; bal: number | null; top: number | null; lp: boolean; sc?: Scan; late?: number };
  f?: number; // sampai menit ke berapa riwayat harganya sudah dilengkapi
}

export type WalletKind = "kol" | "smart";
export interface Trade {
  id: string; // tanda tangan transaksi
  t: number;
  w: string;
  nm: string;
  k: WalletKind;
  side: "b" | "s";
  mint: string;
  amt: number;
  usd: number;
}

export interface Trend {
  id: string;
  score: number;
  src: { k: string; rank: number }[];
  watch?: number; // pengguna CoinGecko yang memantau
}
export interface Meta { name: string; mc: number; vol: number; n: number; h1: number; h24: number }

export interface SrcState { ok: number; err: string | null }
export interface Smart { w: string; pnl: number; win: number; n: number }

/** Yang disimpan robot dan dibaca web. */
export interface Saved {
  v: 1;
  at: number;
  since: number;
  coins: Coin[];
  ref: Coin[];
  calls: Call[];
  control: Call[];
  trades: Trade[];
  smart: Smart[];
  trend: Trend[];
  metas: Meta[];
  hours: Record<string, [born: number, checked: number]>;
  /** Pembuat yang koinnya pernah terekam habis likuiditasnya, dan kapan. */
  burnt?: [dev: string, t: number][];
  /** Koin yang sedang sepi, hanya untuk robot. Tidak dikirim ke pengunjung. */
  nap?: [id: string, born: number][];
  /** Daftar yang batas panggilannya ketat, dibaca robot saja lalu dipakai bersama. */
  lists?: Record<string, string[]>;
  watch?: [id: string, users: number][];
}

export interface Row { c: Coin; r: Report; kol: number; smart: number }
export interface State {
  now: number;
  started: number;
  solUsd: number;
  src: Record<string, SrcState>;
  funnel: { seen: number; read: number; busy: number; safe: number; call: number; perMin: number | null };
  day: { born: number; checked: number } | null;
  dots: [id: string, born: number, mc: number, traders: number, score: number][];
  rows: Row[];
  calls: Call[];
  control: Call[];
  trades: Trade[];
  coins: Record<string, Coin>; // rincian koin yang disebut di call, transaksi, dan trending
  trend: Trend[];
  metas: Meta[];
  smart: number;
  robotAt: number | null;
}

/** Pesan halaman ke pemindai, dan jawabannya. rows null = pencarian gagal. */
export type Ask = { do: "find"; n: string; q: string } | { do: "pin"; id: string };
export interface Answer { found: string; rows: Row[] | null }
