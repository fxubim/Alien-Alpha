"use client";
import { useEffect, useState } from "react";
import { age, int, pct, short, times, usd } from "@/lib/format";
import { analyze, REF, share } from "@/lib/score";
import { netWallets } from "@/lib/wallets";
import type { Coin, State } from "@/lib/types";
import { Logo, Pct } from "./bits";
import { Flash } from "./motion";

const VERDICT = { call: "Layak call", pantau: "Dipantau", lewat: "Tidak lolos" };
const TONE = { ok: "Aman", warn: "Waspada", bad: "Bahaya", none: "Belum terbukti" };
export default function Detail({ s, id, extra, close }: { s: State; id: string | null; extra?: Coin; close: () => void }) {
  const [copied, setCopied] = useState(""), [light, setLight] = useState(false);
  useEffect(() => { const f = () => setLight(document.documentElement.dataset.theme === "siang"); f(); addEventListener("look", f); return () => removeEventListener("look", f); }, []);
  const row = s.rows.find((r) => r.c.id === id), c = row?.c ?? (id ? s.coins[id] : undefined) ?? (extra?.id === id ? extra : undefined);
  if (!id || !c) return <aside className="detail"><header><div className="grow"><h2>{id ? short(id) : ""}</h2></div><button className="x" onClick={close} aria-label="Tutup analisa">✕</button></header><p className="empty pad">Mengambil data koin ini. Kalau tidak muncul dalam satu menit, Jupiter tidak mengenal alamatnya.</p></aside>;
  const young = s.now - c.t < 864e5, call = s.calls.find((x) => x.id === id);
  const r = row?.r ?? analyze(c, s.now, netWallets(s.trades, s.now - 216e5).get(id));
  const noted = new Set(r.checks.map((k) => k.note)), other = [...r.blocks.filter((b) => young || !b.startsWith("Umurnya")), ...r.risks].filter((b) => !noted.has(b));
  const who = s.trades.filter((t) => t.mint === id).slice(0, 6);
  const copy = () => navigator.clipboard?.writeText(id).then(() => { setCopied(id); setTimeout(() => setCopied(""), 1500); });
  return (
    <aside className="detail" aria-label={`Analisa ${c.s}`}>
      <header>
        <Logo src={c.ic} s={c.s || "?"} size={44} />
        <div className="grow"><h2>{c.s || short(id)}</h2><p className="mut clip">{c.n}</p></div>
        <button className="x" onClick={close} aria-label="Tutup analisa">✕</button>
      </header>
      <section className="verdict">
        <svg viewBox="0 0 64 64" className={young ? r.verdict : "lewat"} role="img" aria-label={`Skor ${r.score} dari 100`}><circle cx="32" cy="32" r="27" pathLength="100" /><circle cx="32" cy="32" r="27" pathLength="100" className="arc" style={{ "--s": r.score } as React.CSSProperties} /><text x="32" y="33">{r.score}</text></svg>
        <div><b>{young ? VERDICT[r.verdict] : "Lewat 24 jam, bukan calon call"}</b>
          <p>{young ? r.text.replace(/^Tidak lolos: (.)/, (_, a) => a.toUpperCase()) : `Skornya hanya gambaran kondisi sekarang. Perubahan 24 jam ${pct(c.pc24)}.`}</p>
          {call && <p className="mut">Call pertama {age(s.now - call.t)} lalu di {usd(call.mc0)}, puncak yang terlihat {usd(Math.max(call.peak, c.mc))}.</p>}</div>
      </section>
      <dl>
        <div><dt>Market cap</dt><dd><Flash v={c.mc}>{usd(c.mc)}</Flash></dd></div>
        <div><dt>Jarak ke $1M</dt><dd>{c.mc >= REF ? "Sudah lewat" : c.mc > 0 ? times(REF / c.mc) : "–"}</dd></div>
        <div><dt>Likuiditas</dt><dd>{usd(c.liq)}</dd></div>
        <div><dt>Umur</dt><dd>{age(s.now - c.t)}</dd></div>
        <div><dt>Pemegang</dt><dd>{int(c.h)}</dd></div>
        <div><dt>Beli 5 menit</dt><dd>{c.m5.bv + c.m5.sv > 0 ? `${Math.round(share(c.m5) * 100)}%` : "–"}</dd></div>
        <div><dt>Harga 5 menit</dt><dd><Pct x={c.m5.pc} /></dd></div>
        <div><dt>Harga 1 jam</dt><dd><Pct x={c.h1.pc} /></dd></div>
      </dl>
      <div className="acts">
        <button onClick={copy}>{copied === id ? "Tersalin" : `Salin alamat ${short(id)}`}</button>
        <a href={`https://dexscreener.com/solana/${id}`} target="_blank" rel="noreferrer">DexScreener</a>
        <a href={`https://rugcheck.xyz/tokens/${id}`} target="_blank" rel="noreferrer">RugCheck</a>
        {c.tw && <a href={c.tw} target="_blank" rel="noreferrer nofollow">X</a>}
        {c.web && <a href={c.web} target="_blank" rel="noreferrer nofollow">Situs</a>}
        {c.tg && <a href={c.tg} target="_blank" rel="noreferrer nofollow">Telegram</a>}
      </div>
      <div className="chart"><p>Memuat grafik dari DexScreener…</p><iframe key={`${id}${light}`} title={`Grafik harga ${c.s}`} src={`https://dexscreener.com/solana/${id}?embed=1&loadChartSettings=0&chartLeftToolbar=0&chartTheme=${light ? "light" : "dark"}&theme=${light ? "light" : "dark"}&trades=0&info=0&interval=1`} /></div>
      <section><h3>Pembuat dan keamanan</h3>
        <ul className="checks">{r.checks.map((k) => <li key={k.k} className={k.tone}><b>{k.label}<span>{TONE[k.tone]}</span></b><small>{k.note}</small></li>)}</ul>
        <p className="mut"><small>{c.sc ? `Dipindai lewat RugCheck ${age(s.now - c.sc.at)} lalu. ` : ""}Lolos semua pemeriksaan bukan jaminan. Pembuat masih bisa menjual koinnya kapan saja.</small></p></section>
      {other.length > 0 && <section><h3>Risiko lain</h3><ul className="risks">{other.map((b) => <li key={b} className={r.blocks.includes(b) ? "dn" : ""}>{b}</li>)}</ul></section>}
      <section><h3>Rincian skor</h3><ul className="parts">{r.parts.map((p) => (
        <li key={p.k}><span>{p.label}</span><b>{Math.round(p.got)}<i>/{p.max}</i></b><span className="meter" role="meter" aria-label={p.label} aria-valuemin={0} aria-valuemax={p.max} aria-valuenow={Math.max(0, Math.round(p.got))}><i style={{ "--s": Math.max(0, p.got / p.max) } as React.CSSProperties} /></span><small>{p.note}</small></li>
      ))}</ul></section>
      {who.length > 0 && <section><h3>KOL dan smart wallet di koin ini</h3><ul className="who">{who.map((t) => <li key={t.id + t.w}><b>{t.nm}</b><span className={t.side === "b" ? "up" : "dn"}>{t.side === "b" ? "Beli" : "Jual"} {usd(t.usd)}</span><span className="mut">{age(s.now - t.t)}</span></li>)}</ul></section>}
    </aside>
  );
}
