import { ed25519 } from "@noble/curves/ed25519.js";
import { sha256 } from "@noble/hashes/sha2.js";

const ABC = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
export function decode58(s: string): Uint8Array {
  let n = 0n;
  for (const c of s) n = n * 58n + BigInt(ABC.indexOf(c));
  const out = new Uint8Array(32);
  for (let i = 31; i >= 0; i--, n >>= 8n) out[i] = Number(n & 255n);
  return out;
}
export function encode58(b: Uint8Array): string {
  let n = 0n, s = "";
  for (const x of b) n = (n << 8n) | BigInt(x);
  for (; n > 0n; n /= 58n) s = ABC[Number(n % 58n)] + s;
  for (const x of b) { if (x) break; s = "1" + s; }
  return s;
}
const onCurve = (b: Uint8Array) => { try { ed25519.Point.fromBytes(b); return true; } catch { return false; } };
const text = (s: string) => new TextEncoder().encode(s);
export function findPda(seeds: Uint8Array[], program: string): string {
  for (let bump = 255; bump >= 0; bump--) {
    const h = sha256(Uint8Array.from([...seeds.flatMap((x) => [...x]), bump, ...decode58(program), ...text("ProgramDerivedAddress")]));
    if (!onCurve(h)) return encode58(h);
  }
  throw new Error("PDA tidak ditemukan");
}
const TOKEN = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", ATA = "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL", WSOL = "So11111111111111111111111111111111111111112";
/** Alamat pendamping yang hanya disentuh saat dompet itu sendiri berdagang, jadi bebas dari kiriman spam. */
export function tradeAccounts(w: string): string[] {
  const u = decode58(w), v = text("user_volume_accumulator");
  return [findPda([v, u], "6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P"), findPda([v, u], "pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA"), findPda([u, decode58(TOKEN), decode58(WSOL)], ATA)];
}
