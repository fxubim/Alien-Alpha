"use client";
import { useMemo, useState } from "react";
import { age, int, short, usd } from "@/lib/format";
import type { State, Trade } from "@/lib/types";
import { Empty, Seg, Table } from "./bits";
import { Flash, useFlip } from "./motion";

type Who = "semua" | "kol" | "smart";
type Span = "1" | "6" | "24";
export default function Wallets({ s, sel, pick }: { s: State; sel: string | null; pick: (id: string) => void }) {
  const [who, setWho] = useState<Who>("semua"), [span, setSpan] = useState<Span>("24");
  const list = useMemo(() => s.trades.filter((t) => (who === "semua" || t.k === who) && s.now - t.t < Number(span) * 36e5), [s, who, span]);
  const board = useMemo(() => {
    const m = new Map<string, { id: string; b: number; s: number; w: Map<string, Trade[]>; t: number }>();
    for (const t of list) {
      const x = m.get(t.mint) ?? { id: t.mint, b: 0, s: 0, w: new Map(), t: 0 };
      t.side === "b" ? (x.b += t.usd) : (x.s += t.usd);
      x.w.set(t.nm, [...(x.w.get(t.nm) ?? []), t]);
      x.t = Math.max(x.t, t.t);
      m.set(t.mint, x);
    }
    return [...m.values()].sort((a, b) => b.w.size - a.w.size || b.b + b.s - a.b - a.s).slice(0, 80);
  }, [list]);
  const tape = useFlip<HTMLUListElement>(list.slice(0, 60).map((t) => t.id + t.w).join());
  return <>
    <div className="bar">
      <Seg label="Dompet" value={who} set={setWho} items={[["semua", "Semua"], ["kol", "KOL"], ["smart", "Smart wallet"]]} />
      <Seg label="Rentang waktu" value={span} set={setSpan} items={[["1", "1 jam"], ["6", "6 jam"], ["24", "24 jam"]]} />
    </div>
    {!list.length ? <Empty>{s.now - s.started < 3e5 ? "Sedang membaca riwayat dompet dari jaringan Solana. Transaksi pertama biasanya muncul dalam beberapa menit." : "Tidak ada jual beli yang terlihat di rentang ini. Coba rentang yang lebih panjang."}</Empty> : <div className="two">
      <section><h2>Koin yang mereka beli dan jual</h2><Table rows={board} sel={sel} pick={pick} step={25} face={(x) => { const c = s.coins[x.id]; return { id: x.id, s: c?.s || short(x.id), ic: c?.ic, sub: [...x.w.keys()].slice(0, 3).join(", ") + (x.w.size > 3 ? ` +${x.w.size - 3}` : "") }; }} cols={[
        { t: "Dompet", v: (x) => x.w.size, r: (x) => x.w.size }, { t: "Beli", v: (x) => x.b, r: (x) => <span className="up">{x.b ? usd(x.b) : "–"}</span> }, { t: "Jual", v: (x) => x.s, r: (x) => <span className="dn">{x.s ? usd(x.s) : "–"}</span> },
        { t: "Bersih", v: (x) => x.b - x.s, r: (x) => <span className={x.b >= x.s ? "up" : "dn"}>{x.b >= x.s ? "+" : "−"}{usd(Math.abs(x.b - x.s))}</span> },
        { t: "Market cap", v: (x) => s.coins[x.id]?.mc ?? 0, r: (x) => (s.coins[x.id] ? <Flash v={s.coins[x.id].mc}>{usd(s.coins[x.id].mc)}</Flash> : "–") },
      ]} /></section>
      <section><h2>Transaksi terbaru</h2><ul className="tape" ref={tape}>{list.slice(0, 60).map((t) => { const c = s.coins[t.mint]; return <li key={t.id + t.w} data-id={t.id + t.w}>
        <span className={`side ${t.side}`}>{t.side === "b" ? "Beli" : "Jual"}</span>
        <button className="link" onClick={() => pick(t.mint)}>{c?.s || short(t.mint)}</button>
        <b>{usd(t.usd)}</b><span className="nm clip"><a href={`https://solscan.io/account/${t.w}`} target="_blank" rel="noreferrer">{t.nm}</a><small>{t.k === "kol" ? "KOL" : "Smart wallet"}</small></span>
        <a className="mut" href={`https://solscan.io/tx/${t.id}`} target="_blank" rel="noreferrer" title="Lihat transaksi di Solscan">{age(s.now - t.t)}</a></li>; })}</ul></section>
    </div>}
    <details className="note"><summary>Dari mana daftar dompet ini</summary>
      <p>KOL: 19 dompet yang nama dan alamatnya sama persis di minimal dua situs. Labelnya dari pihak ketiga, bukan konfirmasi pemilik dompet.</p>
      <p>Smart wallet: {int(s.smart)} dompet yang terbukti untung menurut catatan Alien Scope 14 hari terakhir. Minimal 3 koin sudah dijual, 60% di antaranya untung, dan total untung di atas $1.000.</p>
      <p>Dompet yang sedang aktif dibaca tiap 1 sampai 3 menit, yang lama diam lebih jarang. Hanya transaksi $20 ke atas yang ditampilkan.</p>
    </details>
  </>;
}
