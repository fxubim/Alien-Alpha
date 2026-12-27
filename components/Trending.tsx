"use client";
import { useState } from "react";
import { age, int, usd } from "@/lib/format";
import { LISTS } from "@/lib/trend";
import type { State } from "@/lib/types";
import { Empty, Logo, Pct, Score, Seg } from "./bits";

type F = "semua" | "baru" | "kecil";
export default function Trending({ s, sel, pick }: { s: State; sel: string | null; pick: (id: string) => void }) {
  const [f, setF] = useState<F>("semua");
  const list = s.trend.filter((x) => { const c = s.coins[x.id]; return c && (f === "semua" || (f === "baru" ? s.now - c.t < 864e5 : c.mc < 1e6)); });
  return <>
    {s.metas.length > 0 && <section className="metas"><h2>Narasi yang sedang bergerak, semua jaringan</h2><ul>{s.metas.slice(0, 10).map((m) => <li key={m.name}><b>{m.name}</b><Pct x={m.h1} /><small>{int(m.n)} koin, volume {usd(m.vol)}</small></li>)}</ul></section>}
    <div className="bar"><Seg label="Saring" value={f} set={setF} items={[["semua", "Semua koin Solana"], ["baru", "Di bawah 24 jam"], ["kecil", "Di bawah $1M"]]} /></div>
    {list.length ? <div className="scroll"><table>
      <thead><tr><th>Koin</th><th>Ramai</th><th>Muncul di</th><th>Market cap</th><th>1 jam</th><th>24 jam</th><th>Volume 24 jam</th><th>Trader 1 jam</th><th>Dipantau</th></tr></thead>
      <tbody>{list.slice(0, 60).map((x) => { const c = s.coins[x.id]; return <tr key={x.id} className={x.id === sel ? "on" : ""} onClick={() => pick(x.id)}>
        <td><button className="coin"><Logo src={c.ic} s={c.s} /><span><b>{c.s || "Tanpa nama"}</b><small>{age(s.now - c.t)}</small></span></button></td>
        <td><Score x={x.score} /></td>
        <td className="lists">{x.src.map((q) => <span key={q.k}>{LISTS[q.k].label} <b>#{q.rank}</b></span>)}</td>
        <td>{usd(c.mc)}</td><td><Pct x={c.h1.pc} /></td><td><Pct x={c.pc24} /></td><td>{usd(c.v24)}</td><td>{int(c.h1.tr)}</td>
        <td>{x.watch ? int(x.watch) : <span className="mut">–</span>}</td></tr>; })}</tbody></table></div>
      : <Empty>{s.trend.length ? "Tidak ada koin trending yang cocok dengan saringan ini." : "Sedang mengambil daftar trending."}</Empty>}
    <details className="note"><summary>Cara menghitung angka Ramai</summary>
      <p>Gabungan peringkat di lima daftar: paling aktif di Jupiter 5 menit dan 1 jam, trending GeckoTerminal, paling dicari di CoinGecko, dan boost DexScreener. Koin yang muncul di banyak daftar naik ke atas.</p>
      <p>Boost dibayar oleh pemilik koin, jadi bobotnya paling kecil. Kolom Dipantau adalah jumlah pengguna CoinGecko yang memasukkan koin itu ke daftar pantauan mereka.</p>
    </details>
  </>;
}
