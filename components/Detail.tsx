"use client";
import { useState } from "react";
import { age, int, pct, short, times, usd } from "@/lib/format";
import { analyze, REF, share } from "@/lib/score";
import { netWallets } from "@/lib/wallets";
import type { State } from "@/lib/types";
import { Logo, Pct, Score } from "./bits";

const VERDICT = { call: "Call", pantau: "Dipantau", lewat: "Tidak lolos" };
export default function Detail({ s, id, close }: { s: State; id: string | null; close: () => void }) {
  const [copied, setCopied] = useState("");
  const row = s.rows.find((r) => r.c.id === id), c = row?.c ?? (id ? s.coins[id] : undefined);
  if (!id || !c) return <aside className="detail none"><p className="empty">Pilih koin di peta atau tabel untuk membaca analisanya.</p></aside>;
  const young = s.now - c.t < 864e5, call = s.calls.find((x) => x.id === id);
  const r = row?.r ?? analyze(c, s.now, netWallets(s.trades, s.now - 216e5).get(id));
  const who = s.trades.filter((t) => t.mint === id).slice(0, 6);
  const copy = () => navigator.clipboard?.writeText(id).then(() => { setCopied(id); setTimeout(() => setCopied(""), 1500); });
  return (
    <aside className="detail" aria-label={`Analisa ${c.s}`}>
      <header>
        <Logo src={c.ic} s={c.s} size={40} />
        <div className="grow"><h2>{c.s || short(id)}</h2><p className="mut clip">{c.n}</p></div>
        <button className="x" onClick={close} aria-label="Tutup analisa">✕</button>
      </header>
      <div className="acts">
        <button onClick={copy}>{copied === id ? "Tersalin" : `Salin alamat ${short(id)}`}</button>
        <a href={`https://dexscreener.com/solana/${id}`} target="_blank" rel="noreferrer">DexScreener</a>
        <a href={`https://rugcheck.xyz/tokens/${id}`} target="_blank" rel="noreferrer">RugCheck</a>
        {c.tw && <a href={c.tw} target="_blank" rel="noreferrer nofollow">X</a>}
        {c.web && <a href={c.web} target="_blank" rel="noreferrer nofollow">Situs</a>}
      </div>
      <iframe key={id} className="chart" title={`Grafik harga ${c.s}`} loading="lazy" src={`https://dexscreener.com/solana/${id}?embed=1&theme=dark&trades=0&info=0&interval=1`} />
      {young && <section>
        <div className="verdict"><Score x={r.score} v={r.verdict} /><b>{VERDICT[r.verdict]}</b></div>
        <p>{r.text}</p>
        {call && <p className="mut">Call pertama {age(s.now - call.t)} lalu di {usd(call.mc0)}. Sekarang {usd(c.mc)}, puncak yang terlihat {usd(call.peak)}.</p>}
      </section>}
      <dl>
        <div><dt>Market cap</dt><dd>{usd(c.mc)}</dd></div>
        <div><dt>Jarak ke $1M</dt><dd>{c.mc >= REF ? "Sudah lewat" : c.mc > 0 ? times(REF / c.mc) : "–"}</dd></div>
        <div><dt>Likuiditas</dt><dd>{usd(c.liq)}</dd></div>
        <div><dt>Umur</dt><dd>{age(s.now - c.t)}</dd></div>
        <div><dt>Pemegang</dt><dd>{int(c.h)}</dd></div>
        <div><dt>Beli 5 menit</dt><dd>{Math.round(share(c.m5) * 100)}%</dd></div>
        <div><dt>Harga 5 menit</dt><dd><Pct x={c.m5.pc} /></dd></div>
        <div><dt>Harga 1 jam</dt><dd><Pct x={c.h1.pc} /></dd></div>
      </dl>
      {young && <section><h3>Rincian skor</h3><ul className="parts">{r.parts.map((p) => (
        <li key={p.k}><span>{p.label}</span><b>{Math.round(p.got)}<i>/{p.max}</i></b><meter min={0} max={p.max} value={Math.max(0, p.got)} aria-label={p.label} /><small>{p.note}</small></li>
      ))}</ul></section>}
      {young && (r.blocks.length > 0 || r.risks.length > 0) && <section><h3>Risiko</h3><ul className="risks">{r.blocks.map((b) => <li key={b} className="dn">{b}</li>)}{r.risks.map((b) => <li key={b}>{b}</li>)}</ul></section>}
      {who.length > 0 && <section><h3>KOL dan smart wallet di koin ini</h3><ul className="who">{who.map((t) => <li key={t.id + t.w}><b>{t.nm}</b><span className={t.side === "b" ? "up" : "dn"}>{t.side === "b" ? "Beli" : "Jual"} {usd(t.usd)}</span><span className="mut">{age(s.now - t.t)}</span></li>)}</ul></section>}
      {!young && <p className="mut pad">Koin ini sudah lewat 24 jam, jadi tidak dinilai agent. Perubahan 24 jam {pct(c.pc24)}.</p>}
    </aside>
  );
}
