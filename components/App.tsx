"use client";
import { useEffect, useRef, useState } from "react";
import { age, clock } from "@/lib/format";
import type { State } from "@/lib/types";
import Calls from "./Calls";
import Detail from "./Detail";
import Trending from "./Trending";
import Wallets from "./Wallets";

const TABS = [["call", "Call agent"], ["dompet", "KOL dan smart wallet"], ["trending", "Trending"]] as const;
type Tab = (typeof TABS)[number][0];
export default function App() {
  const [s, setS] = useState<State | null>(null), [tab, setTab] = useState<Tab>("call"), [sel, setSel] = useState<string | null>(null), [sound, setSound] = useState(false), [fail, setFail] = useState(false);
  const known = useRef<Set<string> | null>(null), audio = useRef<AudioContext | null>(null);

  useEffect(() => {
    const read = () => { const h = location.hash.slice(1); if (TABS.some(([k]) => k === h)) setTab(h as Tab); };
    read();
    addEventListener("hashchange", read);
    let w: Worker | undefined;
    try {
      w = new Worker(new URL("../lib/live.worker.ts", import.meta.url), { type: "module" });
      w.onmessage = (e) => setS(e.data);
      w.onerror = () => setFail(true);
    } catch { setFail(true); }
    return () => { removeEventListener("hashchange", read); w?.terminate(); };
  }, []);
  // bunyi hanya untuk call yang benar-benar baru, bukan isi awal
  useEffect(() => {
    if (!s) return;
    const old = known.current, fresh = s.calls.filter((c) => !old?.has(c.id) && s.now - c.t < 12e4);
    known.current = new Set(s.calls.map((c) => c.id));
    if (!old || !fresh.length || !sound || !audio.current) return;
    const a = audio.current, o = a.createOscillator(), g = a.createGain();
    o.frequency.setValueAtTime(660, a.currentTime); o.frequency.setValueAtTime(990, a.currentTime + 0.12);
    g.gain.setValueAtTime(0.12, a.currentTime); g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + 0.45);
    o.connect(g).connect(a.destination); o.start(); o.stop(a.currentTime + 0.5);
  }, [s, sound]);
  const go = (k: Tab) => { setTab(k); history.replaceState(null, "", `#${k}`); };
  const pick = (id: string) => { setSel(id); if (innerWidth < 1100) requestAnimationFrame(() => document.querySelector(".detail")?.scrollTo(0, 0)); };
  const shown = sel ?? (tab === "call" && typeof innerWidth !== "undefined" && innerWidth >= 1100 ? s?.calls[0]?.id ?? s?.rows[0]?.c.id ?? null : null);
  const bad = s ? Object.entries(s.src).filter(([, x]) => x.err && s.now - x.ok > 9e4 && s.now - s.started > 3e4) : [];

  return <>
    <header className="top">
      <h1><svg viewBox="0 0 24 24" aria-hidden><path d="M2 5h20" className="ln" /><path d="M3 20c7 0 11-4 15-11" /><circle cx="18.500" cy="8.500" r="2.200" /></svg>Alien Early</h1>
      <nav aria-label="Halaman">{TABS.map(([k, t]) => <button key={k} aria-current={k === tab ? "page" : undefined} onClick={() => go(k)}>{t}</button>)}</nav>
      <div className="stat">
        <button aria-pressed={sound} onClick={() => { audio.current ??= new AudioContext(); audio.current.resume(); setSound(!sound); }}>{sound ? "Bunyi call nyala" : "Bunyi call mati"}</button>
        {s && <span className={bad.length ? "live warn" : "live"}>{bad.length ? `${bad.map(([k]) => k).join(", ")} terganggu` : "Langsung"}, {clock(s.now)}</span>}
      </div>
    </header>
    <main>
      {!s ? <p className="empty big">{fail ? "Browser ini tidak bisa menjalankan pemindai. Coba Chrome, Edge, atau Firefox versi terbaru." : "Menyambung ke data Solana…"}</p> : <div className="work">
        <div className="col">
          {tab === "call" && <Calls s={s} sel={shown} pick={pick} />}
          {tab === "dompet" && <Wallets s={s} sel={shown} pick={pick} />}
          {tab === "trending" && <Trending s={s} sel={shown} pick={pick} />}
          <footer><p>{s.robotAt ? `Robot terakhir mencatat ${age(s.now - s.robotAt)} lalu${s.day ? `, ${s.day.checked.toLocaleString("id-ID")} koin diperiksa dalam 24 jam` : ""}.` : "Robot 24 jam belum aktif. Data terkumpul selama halaman ini terbuka."} Skor adalah aturan hitung, belum terbukti untung, dan bukan saran beli. Kebanyakan koin baru jatuh ke nol.</p></footer>
        </div>
        {(sel || (tab === "call" && shown)) && <Detail s={s} id={shown} close={() => setSel(null)} />}
      </div>}
    </main>
  </>;
}
