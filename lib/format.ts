const id = (x: number, d: number) => x.toLocaleString("id-ID", { minimumFractionDigits: 0, maximumFractionDigits: d });
export const usd = (x: number) => (x >= 1e9 ? `$${id(x / 1e9, 2)}B` : x >= 1e6 ? `$${id(x / 1e6, 2)}M` : x >= 1e3 ? `$${id(x / 1e3, x >= 1e5 ? 0 : 1)}K` : `$${id(x, x < 10 ? 2 : 0)}`);
export const int = (x: number) => id(x, 0);
export const pct = (x: number) => Math.abs(x) < 0.05 ? "0%" : `${x > 0 ? "+" : x < 0 ? "−" : ""}${id(Math.abs(x), Math.abs(x) < 10 ? 1 : 0)}%`;
export const times = (x: number) => `${id(x, x < 10 ? 1 : 0)}×`;
export function age(ms: number) {
  const m = Math.max(0, ms / 60_000);
  return m < 1 ? `${Math.floor(m * 60)} dtk` : m < 60 ? `${Math.floor(m)} mnt` : m < 1440 ? `${Math.floor(m / 60)} jam ${Math.floor(m % 60)} mnt` : `${Math.floor(m / 1440)} hari`;
}
export const clock = (t: number) => new Date(t).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }).replace(":", ".");
export const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;
