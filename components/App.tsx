"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { age, clock } from "@/lib/format";
import type { Answer, Ask, Coin, Row, State } from "@/lib/types";
import Calls from "./Calls";
import Detail from "./Detail";
import Look from "./Look";
import Pulse from "./Pulse";
import Search from "./Search";
import Trending from "./Trending";
import Wallets from "./Wallets";

const TABS = [["call", "Call agent"], ["dompet", "KOL dan smart wallet"], ["trending", "Trending"]] as const;
type Tab = (typeof TABS)[number][0];
export default function App() {
  const [s, setS] = useState<State | null>(null), [tab, setTab] = useState<Tab>("call"), [sel, setSel] = useState<string | null>(null), [sound, setSound] = useState(false), [fail, setFail] = useState(false);
  const [extra, setExtra] = useState<Coin>(); // koin hasil pencarian, dipakai sampai pemindai mengirim angkanya sendiri
  const known = useRef<Set<string> | null>(null), audio = useRef<AudioContext | null>(null), worker = useRef<Worker | null>(null), waits = useRef(new Map<string, (r: Row[] | null) => void>());

  useEffect(() => {
    const read = () => { const [h, id] = location.hash.slice(1).split("/"); if (TABS.some(([k]) => k === h)) setTab(h as Tab); if (id && /^\w{32,44}$/.test(id)) { setSel(id); ask({ do: "pin", id }); } };
    try {
      const w = (worker.current = new Worker(new URL("../lib/live.worker.ts", import.meta.url), { type: "module" }));
      w.onmessage = (e: MessageEvent<State | Answer>) => {
        if (!("found" in e.data)) return setS(e.data);
        waits.current.get(e.data.found)?.(e.data.rows);
        waits.current.delete(e.data.found);
      };
      w.onerror = () => setFail(true);
    } catch { setFail(true); }
    read();
    addEventListener("hashchange", read);
    return () => { removeEventListener("hashchange", read); worker.current?.terminate(); };
  }, []);
  // pemindai lupa koin yang sedang dibuka kalau tab utamanya berganti, jadi diingatkan berkala
  useEffect(() => { if (!sel) return; const id = setInterval(() => ask({ do: "pin", id: sel }), 20_000); return () => clearInterval(id); }, [sel]);
  const ask = (q: Ask) => worker.current?.postMessage(q);
  const find = useCallback((q: string) => new Promise<Row[] | null>((res) => {
    const n = Math.random().toString(36).slice(2);
    waits.current.set(n, res);
    ask({ do: "find", n, q });
    setTimeout(() => { if (waits.current.delete(n)) res(null); }, 20_000);
  }), []);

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
  const mark = (t: Tab, id: string | null) => history.replaceState(null, "", `#${t}${id ? `/${id}` : ""}`);
  const go = (k: Tab) => { setTab(k); mark(k, sel); };
  const pick = useCallback((id: string, c?: Coin) => { if (c) setExtra(c); setSel(id); ask({ do: "pin", id }); mark((location.hash.slice(1).split("/")[0] || "call") as Tab, id); }, []);
  const close = useCallback(() => { setSel(null); mark((location.hash.slice(1).split("/")[0] || "call") as Tab, null); }, []);
  useEffect(() => { if (!sel) return; const k = (e: KeyboardEvent) => { if (e.key === "Escape" && !(e.target instanceof HTMLInputElement)) close(); }; addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, [sel, close]);

  const wide = typeof innerWidth !== "undefined" && innerWidth >= 1100;
  const shown = sel ?? (tab === "call" && wide ? s?.calls[0]?.id ?? s?.rows[0]?.c.id ?? null : null);
  const bad = s ? Object.entries(s.src).filter(([, x]) => x.err && s.now - x.ok > 9e4 && s.now - s.started > 3e4) : [];
  const stale = s?.robotAt ? s.now - s.robotAt > 30 * 60_000 : false;

  return <>
    <header className="top">
      <h1><svg viewBox="0 0 24 24" aria-hidden><path d="M2 5h20" className="ln" /><path d="M3 20c7 0 11-4 15-11" /><circle cx="18.500" cy="8.500" r="2.200" /></svg>Alien Alpha</h1>
      <nav aria-label="Halaman">{TABS.map(([k, t]) => <button key={k} aria-current={k === tab ? "page" : undefined} onClick={() => go(k)}>{t}</button>)}</nav>
      <Search s={s} find={find} pick={pick} />
      <div className="stat">
        {s && <span className={bad.length ? "live warn" : "live"} title={bad.length ? `${bad.map(([k]) => k).join(", ")} terganggu` : "Semua sumber data menjawab"}>{bad.length ? `${bad.length} sumber terganggu` : "Langsung"}, {clock(s.now)}</span>}
        <Look sound={sound} setSound={() => { audio.current ??= new AudioContext(); audio.current.resume(); setSound(!sound); }} />
      </div>
    </header>
    <main>
      {!s ? <p className="empty big">{fail ? "Browser ini tidak bisa menjalankan pemindai. Coba Chrome, Edge, atau Firefox versi terbaru." : "Menyambung ke data Solana…"}</p> : <div className="work">
        <div className="col">
          <Pulse s={s} pick={pick} />
          <div className="page" key={tab}>
            {tab === "call" && <Calls s={s} sel={shown} pick={pick} />}
            {tab === "dompet" && <Wallets s={s} sel={shown} pick={pick} />}
            {tab === "trending" && <Trending s={s} sel={shown} pick={pick} />}
          </div>
          <footer><p>{s.robotAt ? <><span className={stale ? "warn" : ""}>Robot terakhir mencatat {age(s.now - s.robotAt)} lalu</span>{s.day ? `, ${s.day.checked.toLocaleString("id-ID")} koin diperiksa dalam 24 jam` : ""}.</> : "Robot 24 jam belum aktif. Data terkumpul selama halaman ini terbuka."} Skor adalah aturan hitung, belum terbukti untung, dan bukan saran beli. Kebanyakan koin baru jatuh ke nol.</p></footer>
        </div>
        {(sel || (tab === "call" && shown)) && <Detail key={shown} s={s} id={shown} extra={extra} close={close} />}
      </div>}
    </main>
  </>;
}
