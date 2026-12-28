// Pencatat 24/7. Memakai mesin yang sama dengan web, menulis hasilnya ke data/state.json.
// Pemakaian: npm run robot -- [menit], tanpa angka berarti jalan terus.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import kol from "../config/kol.json";
import { Engine } from "../lib/engine";
import { HOUR, MIN } from "../lib/score";
import { pickSmart } from "../lib/wallets";

const minutes = Number(process.argv[2]) || Infinity;
const LEDGER = "https://raw.githubusercontent.com/fxubim/Alien-Scope/data/wallets.json";
const log = (s: string) => console.log(new Date().toISOString().slice(11, 19), s);

const e = new Engine({ by: "robot", kols: kol.wallets.filter((k) => k.chain === "solana"), log, onState: undefined });
mkdirSync("data", { recursive: true });
try { e.seed(JSON.parse(readFileSync("data/state.json", "utf8"))); log(`lanjut: ${e.coins.size} koin, ${e.calls.length} call`); } catch { log("mulai dari kosong"); }

async function smart() {
  try {
    const r = await fetch(LEDGER, { signal: AbortSignal.timeout(180_000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const s = pickSmart((await r.json()).w);
    if (s.length) e.smart = s;
    log(`smart wallet: ${s.length}`);
  } catch (err) { log(`smart wallet gagal dibaca: ${(err as Error).message}`); }
}
function save() {
  writeFileSync("data/state.tmp", JSON.stringify(e.save()));
  renameSync("data/state.tmp", "data/state.json"); // pembaca tidak pernah melihat berkas setengah jadi
  log(`simpan: ${e.coins.size} koin, ${e.save().nap?.length ?? 0} sepi, ${e.calls.length} call, ${e.trades.size} transaksi dompet, ${e.trend.length} trending`);
}

e.start();
smart(); // jangan menahan pemindaian kalau unduhannya lambat
setInterval(save, MIN);
setInterval(smart, 2 * HOUR);
const end = () => { save(); e.stop(); process.exit(0); };
process.on("SIGINT", end);
process.on("SIGTERM", end);
if (minutes < Infinity) setTimeout(end, minutes * MIN);
