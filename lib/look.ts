/** Varian warna. Warna naik dan turun tetap hijau dan merah di semua varian. */
export const THEMES = [
  { k: "orbit", t: "Orbit", bg: "#11152a", a: "#ffb84d", b: "#7ea6ff" },
  { k: "laguna", t: "Laguna", bg: "#0d2022", a: "#f4c95d", b: "#56c7dc" },
  { k: "magma", t: "Magma", bg: "#231619", a: "#ff9a5c", b: "#c9a2f5" },
  { k: "siang", t: "Siang", bg: "#eef1f8", a: "#8c4a00", b: "#2c5bc9" },
] as const;
export type Theme = (typeof THEMES)[number]["k"];

/** Dipasang sebelum halaman digambar supaya tidak berkedip ganti warna. */
export const BOOT = `(()=>{const d=document.documentElement.dataset;let t,m;try{t=localStorage.getItem("aa-theme");m=localStorage.getItem("aa-motion")}catch{}d.theme=${JSON.stringify(THEMES.map((x) => x.k))}.includes(t)?t:"orbit";d.motion=m==="on"||m==="off"?m:matchMedia("(prefers-reduced-motion: reduce)").matches?"off":"on"})()`;

export function setLook(k: "theme" | "motion", v: string) {
  document.documentElement.dataset[k] = v;
  try { localStorage.setItem(`aa-${k}`, v); } catch { /* mode privat: berlaku sampai halaman ditutup */ }
  dispatchEvent(new Event("look"));
}
export const moving = () => document.documentElement.dataset.motion === "on";
