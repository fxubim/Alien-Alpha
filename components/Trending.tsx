"use client";
import { useState } from "react";
import { age, int, usd } from "@/lib/format";
import { LISTS } from "@/lib/trend";
import type { State } from "@/lib/types";
import { Empty, Pct, Score, Seg, Table } from "./bits";
import { Flash } from "./motion";

type F = "semua" | "baru" | "kecil";
export default function Trending({ s, sel, pick }: { s: State; sel: string | null; pick: (id: string) => void }) {
  const [f, setF] = useState<F>("semua");
  const list = s.trend.filter((x) => { const c = s.coins[x.id]; return c && (f === "semua" || (f === "baru" ? s.now - c.t < 864e5 : c.mc < 1e6)); });
  return <>
    {s.metas.length > 0 && <section className="metas"><h2>Narasi yang sedang bergerak, semua jaringan</h2><ul>{s.metas.slice(0, 10).map((m) => <li key={m.name}><b>{m.name}</b><Pct x={m.h1} /><small>{int(m.n)} koin, volume {usd(m.vol)}</small></li>)}</ul></section>}
    <div className="bar"><Seg label="Saring" value={f} set={setF} items={[["semua", "Semua koin Solana"], ["baru", "Di bawah 24 jam"], ["kecil", "Di bawah $1M"]]} /></div>
    {list.length ? <Table rows={list} sel={sel} pick={pick} face={(x) => { const c = s.coins[x.id]; return { id: x.id, s: c.s, ic: c.ic, sub: age(s.now - c.t) }; }} cols={[
      { t: "Ramai", v: (x) => x.score, r: (x) => <Score x={x.score} /> },
      { t: "Muncul di", c: "lists", r: (x) => x.src.map((q) => <span key={q.k}>{LISTS[q.k].label} <b>#{q.rank}</b></span>) },
      { t: "Market cap", v: (x) => s.coins[x.id].mc, r: (x) => <Flash v={s.coins[x.id].mc}>{usd(s.coins[x.id].mc)}</Flash> },
      { t: "1 jam", v: (x) => s.coins[x.id].h1.pc, r: (x) => <Pct x={s.coins[x.id].h1.pc} /> }, { t: "24 jam", v: (x) => s.coins[x.id].pc24, r: (x) => <Pct x={s.coins[x.id].pc24} /> },
      { t: "Volume 24 jam", v: (x) => s.coins[x.id].v24, r: (x) => usd(s.coins[x.id].v24) }, { t: "Trader 1 jam", v: (x) => s.coins[x.id].h1.tr, r: (x) => int(s.coins[x.id].h1.tr) },
      { t: "Dipantau", v: (x) => x.watch ?? 0, r: (x) => (x.watch ? int(x.watch) : <span className="mut">–</span>) },
    ]} />
      : <Empty>{s.trend.length ? "Tidak ada koin trending yang cocok dengan saringan ini." : "Sedang mengambil daftar trending."}</Empty>}
    <details className="note"><summary>Cara menghitung angka Ramai</summary>
      <p>Gabungan peringkat di lima daftar: paling aktif di Jupiter 5 menit dan 1 jam, trending GeckoTerminal, paling dicari di CoinGecko, dan boost DexScreener. Koin yang muncul di banyak daftar naik ke atas.</p>
      <p>Boost dibayar oleh pemilik koin, jadi bobotnya paling kecil. Kolom Dipantau adalah jumlah pengguna CoinGecko yang memasukkan koin itu ke daftar pantauan mereka.</p>
    </details>
  </>;
}
