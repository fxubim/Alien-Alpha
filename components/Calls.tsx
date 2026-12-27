"use client";
import { useState } from "react";
import { stats, type Stats } from "@/lib/calls";
import { age, int, pct, times, usd } from "@/lib/format";
import { CALL_HIGH, CALL_LOW, FOCUS, REF, rugged } from "@/lib/score";
import type { State } from "@/lib/types";
import { Empty, Logo, Pct, Score, Seg } from "./bits";
import Radar from "./Radar";

type View = "call" | "pantau" | "rapor";
type Size = "semua" | "kecil" | "besar";
export default function Calls({ s, sel, pick }: { s: State; sel: string | null; pick: (id: string) => void }) {
  const [view, setView] = useState<View>("call"), [size, setSize] = useState<Size>("semua");
  const fit = (mc: number) => size === "semua" || (size === "kecil") === mc < FOCUS;
  const calls = s.calls.filter((x) => s.now - x.t < 864e5 && fit(x.mc0));
  const watch = s.rows.filter((r) => r.r.verdict === "pantau" && fit(r.c.mc));
  const f = s.funnel, tr = (id: string) => ({ className: id === sel ? "on" : "", onClick: () => pick(id) });
  return <>
    <section className="map">
      <ol className="funnel">
        <li><b>{int(f.seen)}</b> koin dipantau{f.perMin !== null && <span className="mut">, {int(f.perMin)} lahir per menit</span>}</li>
        <li><b>{int(f.busy)}</b> sedang ramai</li>
        <li><b>{int(f.safe)}</b> lolos syarat aman</li>
        <li className="gold"><b>{int(f.call)}</b> layak call sekarang</li>
      </ol>
      <Radar s={s} sel={sel} pick={pick} />
      <p className="key"><span className="k gold">Call, garisnya dari harga saat call</span><span className="k blue">Dipantau</span><span className="k">Koin lain</span><span className="k band">Fokus di bawah $100K</span></p>
    </section>
    <div className="bar">
      <Seg label="Tampilan" value={view} set={setView} items={[["call", `Call 24 jam (${s.calls.filter((x) => s.now - x.t < 864e5).length})`], ["pantau", `Dipantau (${watch.length})`], ["rapor", "Rapor"]]} />
      {view !== "rapor" && <Seg label="Market cap" value={size} set={setSize} items={[["semua", "Semua"], ["kecil", "Di bawah $100K"], ["besar", "Di atas $100K"]]} />}
    </div>
    {view === "call" && (calls.length ? <div className="scroll"><table>
      <thead><tr><th>Koin</th><th>Skor</th><th>Saat call</th><th>Sekarang</th><th>Hasil</th><th>Puncak</th><th>Ke $1M</th><th>Trader 5 mnt</th><th>Call</th></tr></thead>
      <tbody>{calls.map((x) => { const c = s.coins[x.id], mc = c ? (c.mc > 0 || rugged(c) ? c.mc : x.last) : x.last; return <tr key={x.id} {...tr(x.id)}>
        <td><button className="coin"><Logo src={x.ic} s={x.s} /><span><b>{x.s}</b><small>{age(s.now - x.born)}</small></span></button></td>
        <td><Score x={x.sc} v="call" /></td><td>{usd(x.mc0)}</td><td>{mc > 0 ? usd(mc) : <span className="dn">Likuiditas ditarik</span>}</td><td><Pct x={(mc / x.mc0 - 1) * 100} /></td>
        <td>{times(x.peak / x.mc0)}</td><td>{mc >= REF ? "Tembus" : mc > 0 ? times(REF / mc) : "–"}</td><td>{c ? int(c.m5.tr) : "–"}</td><td className="mut">{age(s.now - x.t)} lalu</td></tr>; })}</tbody></table></div>
      : <Empty>Belum ada call di ukuran ini. Agent hanya memanggil koin dengan skor {CALL_LOW} ke atas, atau {CALL_HIGH} ke atas kalau market cap-nya sudah lewat $100K.</Empty>)}
    {view === "pantau" && (watch.length ? <div className="scroll"><table>
      <thead><tr><th>Koin</th><th>Skor</th><th>Market cap</th><th>Ke $1M</th><th>5 mnt</th><th>1 jam</th><th>Likuiditas</th><th>Pemegang</th><th>Trader 5 mnt</th><th>KOL dan smart</th></tr></thead>
      <tbody>{watch.map(({ c, r, kol, smart }) => <tr key={c.id} {...tr(c.id)}>
        <td><button className="coin"><Logo src={c.ic} s={c.s} /><span><b>{c.s || "Tanpa nama"}</b><small>{age(s.now - c.t)}</small></span></button></td>
        <td><Score x={r.score} v="pantau" /></td><td>{usd(c.mc)}</td><td>{times(REF / c.mc)}</td><td><Pct x={c.m5.pc} /></td><td><Pct x={c.h1.pc} /></td>
        <td>{usd(c.liq)}</td><td>{int(c.h)}</td><td>{int(c.m5.tr)}</td><td>{kol + smart ? <span className={kol + smart > 0 ? "up" : "dn"}>{kol + smart > 0 ? `${kol + smart} beli` : `${-kol - smart} jual`}</span> : <span className="mut">–</span>}</td></tr>)}</tbody></table></div>
      : <Empty>Belum ada koin dengan skor 50 ke atas yang lolos syarat aman.</Empty>)}
    {view === "rapor" && <Rapor a={stats(s.calls, s.now)} b={stats(s.control, s.now)} />}
  </>;
}
function Rapor({ a, b }: { a: Stats; b: Stats }) {
  const p = (x: number, n: number) => (n ? `${Math.round((x / n) * 100)}%` : "–"), m = (x: number | null) => (x === null ? "–" : pct(x));
  const rows: [string, string, string][] = [
    ["Koin yang sudah lewat 1 jam", int(a.n), int(b.n)], ["Hasil tengah setelah 1 jam", m(a.med), m(b.med)],
    ["Pernah naik 2×", p(a.twice, a.n), p(b.twice, b.n)], ["Pernah turun separuh", p(a.half, a.n), p(b.half, b.n)], ["Menyentuh $1M", p(a.hit, a.n), p(b.hit, b.n)],
  ];
  return <div className="rapor">
    <p>Setiap call ditemani satu koin acak yang sama-sama ramai tapi tidak dipilih. Kalau call tidak lebih baik dari koin acak, skornya belum berguna.</p>
    <div className="scroll"><table><thead><tr><th>Ukuran</th><th>Call agent</th><th>Koin acak</th></tr></thead><tbody>{rows.map(([l, x, y]) => <tr key={l}><td>{l}</td><td><b>{x}</b></td><td>{y}</td></tr>)}</tbody></table></div>
    {a.n < 30 && <p className="mut">Baru {a.n} call yang bisa dinilai. Tunggu minimal 30 sebelum percaya angkanya.</p>}
    <p className="mut">Dihitung dari catatan 7 hari terakhir, belum dikurangi biaya dan selisih harga saat jual beli.</p>
  </div>;
}
