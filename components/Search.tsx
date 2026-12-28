"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { age, short, usd } from "@/lib/format";
import { analyze, DAY } from "@/lib/score";
import type { Coin, Row, State } from "@/lib/types";
import { Logo, Pct, Score } from "./bits";

type Hit = Pick<Row, "c" | "r">;
/** Cari koin Solana apa pun. Yang sudah dipantau muncul seketika, sisanya ditanyakan ke Jupiter. */
export default function Search({ s, find, pick }: { s: State | null; find: (q: string) => Promise<Row[] | null>; pick: (id: string, c?: Coin) => void }) {
  const [q, setQ] = useState(""), [open, setOpen] = useState(false), [at, setAt] = useState(0), [far, setFar] = useState<{ q: string; rows: Row[] | null } | null>(null);
  const inp = useRef<HTMLInputElement>(null), box = useRef<HTMLDivElement>(null);
  const key = q.trim().toLowerCase(), addr = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(q.trim()), ready = !!s;

  useEffect(() => {
    const down = (e: KeyboardEvent) => { if (e.key === "/" && !/^(input|textarea)$/i.test((e.target as HTMLElement).tagName)) { e.preventDefault(); inp.current?.focus(); } };
    const out = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    addEventListener("keydown", down);
    addEventListener("pointerdown", out);
    return () => { removeEventListener("keydown", down); removeEventListener("pointerdown", out); };
  }, []);
  useEffect(() => {
    if (key.length < 2 || !ready) return;
    let live = true;
    const id = setTimeout(() => find(q.trim()).then((rows) => { if (live) setFar({ q: key, rows }); }), addr ? 0 : 400);
    return () => { live = false; clearTimeout(id); };
  }, [key, addr, ready]); // eslint-disable-line react-hooks/exhaustive-deps

  const near = useMemo(() => {
    if (!s || key.length < 1) return [];
    const m = new Map<string, Hit>(s.rows.map((r) => [r.c.id, r]));
    for (const c of Object.values(s.coins)) if (!m.has(c.id)) m.set(c.id, { c, r: analyze(c, s.now) });
    const rank = ({ c }: Hit) => { const a = c.s.toLowerCase(); return c.id.toLowerCase() === key ? 0 : a === key ? 1 : a.startsWith(key) ? 2 : a.includes(key) || c.n.toLowerCase().includes(key) ? 3 : 9; };
    return [...m.values()].map((x) => [x, rank(x)] as const).filter((x) => x[1] < 9).sort((a, b) => a[1] - b[1] || b[0].c.mc - a[0].c.mc).slice(0, 6).map((x) => x[0]);
  }, [s, key]);
  const fresh = far?.q === key ? far : null;
  const hits: Hit[] = [...near, ...(fresh?.rows ?? []).filter((r) => !near.some((n) => n.c.id === r.c.id))].slice(0, 14);
  const go = (h: Hit) => { pick(h.c.id, h.c); setOpen(false); inp.current?.blur(); };
  const show = open && key.length > 0, i = Math.min(at, hits.length - 1);
  return <div className="find" ref={box}>
    <svg viewBox="0 0 24 24" aria-hidden><circle cx="10.500" cy="10.500" r="6.500" /><path d="M15.500 15.500 21 21" /></svg>
    <input ref={inp} value={q} placeholder="Cari koin atau tempel alamat" aria-label="Cari koin Solana" role="combobox" aria-expanded={show} aria-controls="hits" aria-activedescendant={show && hits[i] ? `hit${i}` : undefined}
      autoComplete="off" spellCheck={false} enterKeyHint="search" maxLength={60}
      onChange={(e) => { setQ(e.target.value); setAt(0); setOpen(true); }} onFocus={() => setOpen(true)}
      onKeyDown={(e) => {
        if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setAt(Math.max(0, Math.min(hits.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)))); }
        else if (e.key === "Enter" && hits[i]) go(hits[i]);
        else if (e.key === "Escape") { setOpen(false); inp.current?.blur(); }
      }} />
    {q ? <button className="clear" aria-label="Hapus pencarian" onClick={() => { setQ(""); inp.current?.focus(); }}>✕</button> : <kbd aria-hidden>/</kbd>}
    {show && <div className="hits">
      <ul id="hits" role="listbox" aria-label="Hasil pencarian">{hits.map((h, n) => <li key={h.c.id} id={`hit${n}`} role="option" aria-selected={n === i} onPointerMove={() => setAt(n)} onClick={() => go(h)}>
        <Logo src={h.c.ic} s={h.c.s || "?"} /><span className="grow"><b className="clip">{h.c.s || short(h.c.id)}</b><small className="clip">{h.c.n}</small></span>
        <span className="num"><b>{h.c.mc > 0 ? usd(h.c.mc) : "–"}</b><small>{s ? age(s.now - h.c.t) : ""}</small></span><span className="num"><Pct x={h.c.h1.pc} /><small>1 jam</small></span>
        {s && s.now - h.c.t < DAY ? <Score x={h.r.score} v={h.r.verdict} /> : <span className="score none" title="Lewat 24 jam, tidak dinilai untuk call">–</span>}</li>)}</ul>
      <p role="status">{key.length < 2 ? "Ketik minimal 2 huruf." : !fresh ? "Mencari di seluruh koin Solana…" : fresh.rows === null ? "Pencarian Jupiter sedang dibatasi. Tunggu beberapa detik, lalu ubah kata kuncinya." : hits.length ? `${hits.length} koin. Alamat yang sama persis lebih aman daripada nama, karena nama bisa ditiru.` : "Tidak ada koin Solana yang cocok. Coba tempel alamat kontraknya."}</p>
    </div>}
  </div>;
}
