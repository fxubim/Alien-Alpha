"use client";
import { useState } from "react";
import { pct } from "@/lib/format";

export function Logo({ src, s, size = 28 }: { src?: string; s: string; size?: number }) {
  const [bad, setBad] = useState<string>();
  return src && bad !== src
    // eslint-disable-next-line @next/next/no-img-element
    ? <img className="logo" src={src} alt="" width={size} height={size} loading="lazy" referrerPolicy="no-referrer" onError={() => setBad(src)} />
    : <span className="logo" style={{ width: size, height: size }} aria-hidden>{[...s][0] ?? "?"}</span>;
}
export const Pct = ({ x }: { x: number | null | undefined }) => (x === null || x === undefined || !Number.isFinite(x) ? <span className="mut">–</span> : <span className={x > 0 ? "up" : x < 0 ? "dn" : "mut"}>{pct(x)}</span>);
export const Score = ({ x, v }: { x: number; v?: string }) => <span className={`score ${v ?? ""}`} style={{ "--s": `${x}%` } as React.CSSProperties}>{x}</span>;
export function Seg<T extends string>({ value, set, items, label }: { value: T; set: (v: T) => void; items: [T, string][]; label: string }) {
  return <div className="seg" role="group" aria-label={label}>{items.map(([k, t]) => <button key={k} aria-pressed={k === value} onClick={() => set(k)}>{t}</button>)}</div>;
}
export const Empty = ({ children }: { children: React.ReactNode }) => <p className="empty">{children}</p>;
