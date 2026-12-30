"use client";
import { useState } from "react";
import probes from "@/config/uji.json";
import { RULES, signs, stats, type Stats } from "@/lib/calls";
import { age, int, pct, times, usd } from "@/lib/format";
import { CALL_HIGH, CALL_LOW, FOCUS, REF, rugged } from "@/lib/score";
import { checks } from "@/lib/risk";
import type { Call, Coin, Row, State } from "@/lib/types";
import { type Col, Empty, Pct, Score, Seg, Table } from "./bits";
import { Flash, Roll } from "./motion";
import Radar from "./Radar";

type View = "call" | "pantau" | "semua" | "rapor";
type Size = "semua" | "kecil" | "besar";
/** Tanda terburuk dari semua pemeriksaan. Makin tinggi makin berisiko. */
const danger = (c?: Coin) => { if (!c) return -1; const k = checks(c).map((x) => x.tone); return k.includes("bad") ? 3 : k.includes("warn") ? 2 : c.sc ? 1 : 0; };
const RISK = [<span key="0" className="mut">Belum dipindai</span>, <span key="1" className="up">Tak ada tanda</span>, <span key="2" className="warn">Waspada</span>, <span key="3" className="dn">Bahaya</span>];
const risk = (c?: Coin) => RISK[danger(c)] ?? <span className="mut">–</span>;
const wallets = (x: Row) => x.kol + x.smart;
const base: Col<Row>[] = [
  { t: "Risiko", v: (x) => danger(x.c), r: (x) => risk(x.c) },
  { t: "Market cap", v: (x) => x.c.mc, r: (x) => <Flash v={x.c.mc}>{usd(x.c.mc)}</Flash> }, { t: "Ke $1M", v: (x) => REF / x.c.mc, r: (x) => times(REF / x.c.mc) },
  { t: "5 mnt", v: (x) => x.c.m5.pc, r: (x) => <Pct x={x.c.m5.pc} /> }, { t: "1 jam", v: (x) => x.c.h1.pc, r: (x) => <Pct x={x.c.h1.pc} /> },
  { t: "Likuiditas", v: (x) => x.c.liq, r: (x) => usd(x.c.liq) }, { t: "Pemegang", v: (x) => x.c.h, r: (x) => int(x.c.h) }, { t: "Trader 5 mnt", v: (x) => x.c.m5.tr, r: (x) => int(x.c.m5.tr) },
  { t: "KOL dan smart", v: wallets, r: (x) => (wallets(x) ? <span className={wallets(x) > 0 ? "up" : "dn"}>{wallets(x) > 0 ? `${wallets(x)} beli` : `${-wallets(x)} jual`}</span> : <span className="mut">–</span>) },
];
const score: Col<Row> = { t: "Skor", v: (x) => x.r.score, r: (x) => <Score x={x.r.score} v={x.r.verdict} /> };
const why: Col<Row> = { t: "Hasil penilaian", c: "why", r: (x) => (x.r.verdict === "call" ? <span className="gold">Layak call</span> : x.r.verdict === "pantau" ? "Dipantau" : <span className="mut">{x.r.blocks[0] ?? "Skornya masih rendah"}</span>) };

export default function Calls({ s, sel, pick }: { s: State; sel: string | null; pick: (id: string) => void }) {
  const [view, setView] = useState<View>("call"), [size, setSize] = useState<Size>("semua");
  const fit = (mc: number) => size === "semua" || (size === "kecil") === mc < FOCUS;
  const day = s.calls.filter((x) => s.now - x.t < 864e5), calls = day.filter((x) => fit(x.mc0));
  const rows = s.rows.filter((r) => fit(r.c.mc)), watch = rows.filter((r) => r.r.verdict === "pantau");
  const mc = (x: Call) => { const c = s.coins[x.id]; return c && (c.mc > 0 || rugged(c)) ? c.mc : x.last; }, gain = (x: Call) => (mc(x) / x.mc0 - 1) * 100, tr = (x: Call) => s.coins[x.id]?.m5.tr;
  const cols: Col<Call>[] = [
    { t: "Skor", v: (x) => x.sc, r: (x) => <Score x={x.sc} v="call" /> }, { t: "Risiko kini", v: (x) => danger(s.coins[x.id]), r: (x) => risk(s.coins[x.id]) }, { t: "Saat call", v: (x) => x.mc0, r: (x) => usd(x.mc0) },
    { t: "Sekarang", v: mc, r: (x) => <Flash v={mc(x)}>{mc(x) > 0 ? usd(mc(x)) : <span className="dn">Likuiditas ditarik</span>}</Flash> }, { t: "Hasil", v: gain, r: (x) => <Pct x={gain(x)} /> },
    { t: "Puncak", v: (x) => x.peak / x.mc0, r: (x) => times(Math.max(x.peak, mc(x)) / x.mc0) }, { t: "Ke $1M", v: (x) => (mc(x) > 0 ? REF / mc(x) : 0), r: (x) => (mc(x) >= REF ? "Tembus" : mc(x) > 0 ? times(REF / mc(x)) : "–") },
    { t: "Trader 5 mnt", v: (x) => tr(x) ?? -1, r: (x) => (tr(x) === undefined ? "–" : int(tr(x)!)) }, { t: "Call", v: (x) => x.t, r: (x) => <span className="mut">{age(s.now - x.t)} lalu</span> },
  ];
  const face = (x: Row) => ({ id: x.c.id, s: x.c.s, ic: x.c.ic, sub: age(s.now - x.c.t) });
  const f = s.funnel, steps = [["koin dipantau", f.seen, f.perMin !== null ? `${int(f.perMin)} lahir per menit` : ""], ["sedang ramai", f.busy, "minimal 4 trader dalam 5 menit"], ["lolos syarat aman", f.safe, "pembuat, likuiditas, sebaran"], ["layak call sekarang", f.call, `skor ${CALL_LOW} ke atas`]] as const;
  return <>
    <section className="map">
      <ol className="funnel">{steps.map(([t, n, sub], i) => <li key={t} className={i === 3 ? "last" : ""}><b><Roll x={n} f={int} /></b><span>{t}</span><small>{sub}</small></li>)}</ol>
      <Radar s={s} sel={sel} pick={pick} />
      <p className="key"><span className="k gold">Call, garisnya dari harga saat call</span><span className="k blue">Dipantau</span><span className="k">Koin lain</span><span className="k band">Fokus di bawah $100K</span></p>
    </section>
    <div className="bar">
      <Seg label="Tampilan" value={view} set={setView} items={[["call", `Call 24 jam (${day.length})`], ["pantau", `Dipantau (${watch.length})`], ["semua", `Semua dinilai (${rows.length})`], ["rapor", "Rapor"]]} />
      {view !== "rapor" && <Seg label="Market cap" value={size} set={setSize} items={[["semua", "Semua"], ["kecil", "Di bawah $100K"], ["besar", "Di atas $100K"]]} />}
    </div>
    {view === "call" && (calls.length ? <Table rows={calls} cols={cols} face={(x) => ({ id: x.id, s: x.s, ic: x.ic, sub: age(s.now - x.born) })} sel={sel} pick={pick} />
      : <Empty>Belum ada call di ukuran ini. Agent hanya memanggil koin yang lolos pindai keamanan dengan skor {CALL_LOW} ke atas, atau {CALL_HIGH} ke atas kalau market cap-nya sudah lewat $100K.</Empty>)}
    {view === "pantau" && (watch.length ? <Table rows={watch} cols={[score, ...base]} face={face} sel={sel} pick={pick} /> : <Empty>Belum ada koin dengan skor 50 ke atas yang lolos syarat aman.</Empty>)}
    {view === "semua" && (rows.length ? <Table key="semua" rows={rows} cols={[score, why, ...base.filter((c) => c.t !== "Ke $1M")]} face={face} sel={sel} pick={pick} /> : <Empty>Belum ada koin ramai di ukuran ini. Daftar terisi sendiri begitu ada yang mulai diperdagangkan.</Empty>)}
    {view === "rapor" && <Rapor s={s} />}
  </>;
}
function Rapor({ s }: { s: State }) {
  const [all, setAll] = useState<"kini" | "semua">("semua");
  const ok = (x: Call) => all === "semua" || x.rv === RULES, a = stats(s.calls.filter(ok), s.now), b = stats(s.control.filter(ok), s.now);
  const p = (x: number, n: number) => (n ? `${Math.round((x / n) * 100)}%` : "–"), m = (x: number | null) => (x === null ? "–" : pct(x));
  const bars: [string, (q: Stats) => number][] = [["Pernah naik 2×", (q) => q.twice], ["Pernah turun separuh", (q) => q.half], ["Menyentuh $1M", (q) => q.hit]];
  const tested = signs([...s.calls, ...s.control].filter(ok), s.now, all === "semua" ? probes : []).filter((x) => x.yes.n >= 5 && x.no.n >= 5), cell = (q: { n: number; dead: number }) => <td>{p(q.dead, q.n)} <small>dari {int(q.n)} koin</small></td>;
  return <div className="rapor">
    <Seg label="Aturan skor" value={all} set={setAll} items={[["semua", "Semua catatan"], ["kini", "Aturan skor terbaru saja"]]} />
    <p>Setiap call ditemani satu koin acak yang sama-sama ramai tapi tidak dipilih. Kalau call tidak lebih baik dari koin acak, skornya belum berguna.</p>
    <div className="scroll"><table><thead><tr><th>Ukuran</th><th>Call agent</th><th>Koin acak</th></tr></thead><tbody>
      <tr><td>Koin yang sudah lewat 1 jam</td><td><b>{int(a.n)}</b></td><td>{int(b.n)}</td></tr>
      <tr><td>Hasil tengah setelah 1 jam</td><td><b>{m(a.med)}</b></td><td>{m(b.med)}</td></tr>
      {bars.map(([l, v]) => <tr key={l}><td>{l}</td>{[a, b].map((q, i) => <td key={i}><span className={i ? "ratio" : "ratio us"} style={{ "--s": q.n ? v(q) / q.n : 0 } as React.CSSProperties}>{p(v(q), q.n)}</span></td>)}</tr>)}
    </tbody></table></div>
    {a.n < 30 && <p className="mut">Baru {a.n} call yang bisa dinilai. Tunggu minimal 30 sebelum percaya angkanya.</p>}
    <h3>Apakah tanda risikonya berguna?</h3>
    <p>Bagian koin yang jatuh 80% ke atas setelah dicatat, dengan dan tanpa tiap tanda. Call dan koin acak dihitung bersama{all === "semua" ? `, ditambah ${probes.length} koin uji dari 29 Des 2026` : ""}. Pada catatan dari sebelum saringan keamanan dipasang, riwayat pembuat diisi belakangan dan sebaran pemegangnya dikosongkan. Selain baris launchpad, hanya koin launchpad yang dihitung.</p>
    {tested.length ? <div className="scroll"><table><thead><tr><th>Tanda saat dicatat</th><th>Ada tandanya</th><th>Tidak ada</th></tr></thead><tbody>{tested.map((x) => <tr key={x.label}><td>{x.label}</td>{cell(x.yes)}{cell(x.no)}</tr>)}</tbody></table></div>
      : <p className="mut">Mulai terisi setelah ada minimal lima koin dengan tanda itu dan lima tanpa, semuanya sudah lewat 1 jam.</p>}
    <p className="mut">Dihitung dari catatan 7 hari terakhir, belum dikurangi biaya dan selisih harga saat jual beli. Menit yang terlewat robot dilengkapi dari riwayat harga GeckoTerminal.</p>
  </div>;
}
