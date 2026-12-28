"use client";
import { age, short, usd } from "@/lib/format";
import type { State } from "@/lib/types";
import { useFlip } from "./motion";

/** Kejadian terakhir: call baru dan jual beli dompet yang dikenal, yang terbaru di kiri. */
export default function Pulse({ s, pick }: { s: State; pick: (id: string) => void }) {
  const list = [
    ...s.calls.slice(0, 8).map((c) => ({ id: `c${c.id}`, mint: c.id, t: c.t, k: "call", a: "Call", b: c.s, c: usd(c.mc0) })),
    ...s.trades.slice(0, 14).map((t) => ({ id: t.id + t.w, mint: t.mint, t: t.t, k: t.side === "b" ? "up" : "dn", a: `${t.nm} ${t.side === "b" ? "beli" : "jual"}`, b: s.coins[t.mint]?.s || short(t.mint), c: usd(t.usd) })),
  ].sort((a, b) => b.t - a.t).slice(0, 14);
  const box = useFlip<HTMLUListElement>(list.map((x) => x.id).join(), "x");
  if (!list.length) return null;
  return <section className="pulse" aria-label="Kejadian terakhir"><ul ref={box}>{list.map((x) => <li key={x.id} data-id={x.id}><button onClick={() => pick(x.mint)}><span className={x.k}>{x.a}</span> <b>{x.b}</b> {x.c}<small>{age(s.now - x.t)}</small></button></li>)}</ul></section>;
}
