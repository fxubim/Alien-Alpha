import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import "./globals.css";

const archivo = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font-archivo" });
export const metadata: Metadata = {
  title: "Alien Early: scan koin Solana baru sebelum $1M",
  description: "Agent yang menilai koin Solana berumur di bawah 24 jam, memantau jual beli KOL dan smart wallet, dan mengurutkan koin yang sedang ramai.",
};
export const viewport: Viewport = { themeColor: "#16191e" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="id" className={archivo.variable}><body>{children}</body></html>;
}
