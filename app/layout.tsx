import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import { BOOT } from "@/lib/look";
import "./globals.css";

const archivo = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font-archivo" });
export const metadata: Metadata = {
  title: "Alien Alpha: scan koin Solana baru sebelum $1M",
  description: "Agent yang menilai koin Solana berumur di bawah 24 jam, memantau jual beli KOL dan smart wallet, dan mengurutkan koin yang sedang ramai.",
};
export const viewport: Viewport = { themeColor: "#11152a" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="id" className={archivo.variable} data-theme="orbit" data-motion="on" suppressHydrationWarning>
    <head><script dangerouslySetInnerHTML={{ __html: BOOT }} /></head>
    <body>{children}</body>
  </html>;
}
