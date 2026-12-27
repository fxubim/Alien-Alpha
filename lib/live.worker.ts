// Mesin scan di Web Worker, supaya tetap jalan saat tab tidak sedang dilihat.
import kol from "../config/kol.json";
import { Engine } from "./engine";
import type { Saved, State } from "./types";

const kols = kol.wallets.filter((k) => k.chain === "solana");
const air = new BroadcastChannel("alien-alpha");
air.onmessage = (e) => postMessage(e.data);

const db = new Promise<IDBDatabase | null>((res) => {
  try {
    const q = indexedDB.open("alien-alpha", 1);
    q.onupgradeneeded = () => q.result.createObjectStore("kv");
    q.onsuccess = () => res(q.result);
    q.onerror = () => res(null);
  } catch { res(null); }
});
async function kv<T>(mode: IDBTransactionMode, fn: (o: IDBObjectStore) => IDBRequest): Promise<T | undefined> {
  const d = await db;
  if (!d) return undefined;
  return new Promise((res) => {
    const r = fn(d.transaction("kv", mode).objectStore("kv"));
    r.onsuccess = () => res(r.result);
    r.onerror = () => res(undefined);
  });
}

async function main() {
  const send = (s: State) => { postMessage(s); air.postMessage(s); };
  const e = new Engine({ by: "browser", kols, onState: send });
  const robot = async () => {
    try {
      const r = await fetch("/api/robot", { signal: AbortSignal.timeout(20_000) });
      if (r.ok) e.seed((await r.json()) as Saved, true);
    } catch { /* robot belum aktif: web tetap jalan dari data langsung */ }
  };
  const mine = await kv<Saved>("readonly", (o) => o.get("state"));
  if (mine) e.seed(mine);
  await robot();
  e.start();
  setInterval(robot, 60_000);
  setInterval(() => kv("readwrite", (o) => o.put(e.save(), "state")), 20_000);
}
// Tab kedua hanya menonton tab pertama, supaya sumber data tidak dipanggil dua kali.
if (navigator.locks) navigator.locks.request("alien-alpha", () => { main(); return new Promise(() => {}); });
else main();
