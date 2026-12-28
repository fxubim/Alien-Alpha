"use client";
import { useState } from "react";
import { pct } from "@/lib/format";
import { useFlip } from "./motion";

export function Logo({ src, s, size = 30 }: { src?: string; s: string; size?: number }) {
  const [bad, setBad] = useState<string>();
  return src && bad !== src
    // eslint-disable-next-line @next/next/no-img-element
    ? <img className="logo" src={src} alt="" width={size} height={size} loading="lazy" referrerPolicy="no-referrer" onError={() => setBad(src)} />
    : <span className="logo" style={{ width: size, height: size }} aria-hidden>{[...s][0] ?? "?"}</span>;
}
export const Pct = ({ x }: { x: number | null | undefined }) => (x === null || x === undefined || !Number.isFinite(x) ? <span className="mut">–</span> : <span className={x > 0 ? "up" : x < 0 ? "dn" : "mut"}>{pct(x)}</span>);
export const Score = ({ x, v }: { x: number; v?: string }) => <span className={`score ${v ?? ""}`} style={{ "--s": `${x}%` } as React.CSSProperties}>{x}</span>;
export function Seg<T extends string>({ value, set, items, label }: { value: T; set: (v: T) => void; items: (readonly [T, string])[]; label: string }) {
  return <div className="seg" role="group" aria-label={label}>{items.map(([k, t]) => <button key={k} aria-pressed={k === value} onClick={() => set(k)}>{t}</button>)}</div>;
}
export const Empty = ({ children }: { children: React.ReactNode }) => <p className="empty">{children}</p>;

/** Tabel koin yang bisa diurutkan. Tanpa urutan pilihan, urutannya mengikuti daftar asal. */
export interface Col<T> { t: string; v?: (x: T) => number; r: (x: T) => React.ReactNode; c?: string }
export interface Face { id: string; s?: string; ic?: string; sub: React.ReactNode }
export function Table<T>({ rows, face, cols, sel, pick, step = 40 }: { rows: T[]; face: (x: T) => Face; cols: Col<T>[]; sel: string | null; pick: (id: string) => void; step?: number }) {
  const [by, setBy] = useState<{ t: string; d: 1 | -1 } | null>(null), [n, setN] = useState(step);
  const col = by && cols.find((c) => c.t === by.t)?.v;
  const list = (col ? [...rows].sort((a, b) => (col(b) - col(a)) * by!.d) : rows).slice(0, n);
  const body = useFlip<HTMLTableSectionElement>(list.map((x) => face(x).id).join());
  const turn = (t: string) => setBy((o) => (o?.t !== t ? { t, d: 1 } : o.d === 1 ? { t, d: -1 } : null));
  return <>
    <div className="scroll"><table>
      <thead><tr><th>Koin</th>{cols.map((c) => <th key={c.t} className={c.c} aria-sort={by?.t === c.t ? (by.d === 1 ? "descending" : "ascending") : undefined}>{c.v ? <button onClick={() => turn(c.t)}>{c.t}<i aria-hidden>{by?.t === c.t ? (by.d === 1 ? "▼" : "▲") : ""}</i></button> : c.t}</th>)}</tr></thead>
      <tbody ref={body}>{list.map((x) => { const f = face(x); return <tr key={f.id} data-id={f.id} className={f.id === sel ? "row on" : "row"} onClick={() => pick(f.id)}>
        <td><button className="coin"><Logo src={f.ic} s={f.s || "?"} /><span><b>{f.s || "Tanpa nama"}</b><small className="clip">{f.sub}</small></span></button></td>
        {cols.map((c) => <td key={c.t} className={c.c}>{c.r(x)}</td>)}</tr>; })}</tbody>
    </table></div>
    {rows.length > n && <button className="more" onClick={() => setN(n + step)}>Tampilkan {Math.min(step, rows.length - n)} koin lagi</button>}
  </>;
}
