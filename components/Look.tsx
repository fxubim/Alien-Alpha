"use client";
import { useEffect, useRef, useState } from "react";
import { setLook, THEMES } from "@/lib/look";

export default function Look({ sound, setSound }: { sound: boolean; setSound: () => void }) {
  const [open, setOpen] = useState(false), [, redraw] = useState(0), box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const out = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) setOpen(false); };
    addEventListener("pointerdown", out);
    addEventListener("keydown", out);
    return () => { removeEventListener("pointerdown", out); removeEventListener("keydown", out); };
  }, [open]);
  const d = typeof document === "undefined" ? { theme: "orbit", motion: "on" } : document.documentElement.dataset;
  const set = (k: "theme" | "motion", v: string) => { setLook(k, v); redraw((n) => n + 1); };
  return <div className="look" ref={box}>
    <button className="btn" aria-expanded={open} aria-haspopup="true" onClick={() => setOpen(!open)}><span className="dots" aria-hidden><i /><i /><i /></span>Tampilan</button>
    {open && <div className="pop" role="group" aria-label="Tampilan">
      <div className="themes">{THEMES.map((t) => <button key={t.k} aria-pressed={d.theme === t.k} onClick={() => set("theme", t.k)}>
        <span className="chip" style={{ background: t.bg }} aria-hidden><i style={{ background: t.a }} /><i style={{ background: t.b }} /></span>{t.t}</button>)}</div>
      <button className="sw" role="switch" aria-checked={d.motion === "on"} onClick={() => set("motion", d.motion === "on" ? "off" : "on")}>Gerak dan animasi<i aria-hidden /></button>
      <button className="sw" role="switch" aria-checked={sound} onClick={setSound}>Bunyi saat ada call baru<i aria-hidden /></button>
    </div>}
  </div>;
}
