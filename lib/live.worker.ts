// Mesin scan di Web Worker, supaya tetap jalan saat tab tidak sedang dilihat.
import kol from "../config/kol.json";
import { Engine } from "./engine";
import type { Answer, Ask, Saved, State } from "./types";

const kols = kol.wallets.filter((k) => k.chain === "solana");
const air = new BroadcastChannel("alien-alpha");
let boss: Engine | null = null; // hanya ada di tab yang memindai

/** Permintaan dari halaman. Tab yang hanya menonton meneruskannya ke tab yang memindai. */
async function serve(q: Ask): Promise<Answer | null> {
  if (q.do === "pin") { boss!.pin(q.id); return null; }
  try { return { found: q.n, rows: await boss!.find(q.q) }; } catch { return { found: q.n, rows: null }; }
}
onmessage = async (e: MessageEvent<Ask>) => {
  if (!boss) return air.postMessage(e.data);
  const a = await serve(e.data);
  if (a) postMessage(a);
};
air.onmessage = async (e) => {
  if (!e.data?.do) return postMessage(e.data);
  if (!boss) return;
  const a = await serve(e.data);
  if (a) air.postMessage(a);
};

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
  boss = e;
  e.start();
  setInterval(robot, 2 * 60_000);
  setInterval(() => kv("readwrite", (o) => o.put(e.save(), "state")), 20_000);
}
// Tab kedua hanya menonton tab pertama, supaya sumber data tidak dipanggil dua kali.
if (navigator.locks) navigator.locks.request("alien-alpha", () => { main(); return new Promise(() => {}); });
else main();
