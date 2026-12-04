import type { Metadata, Viewport } from "next";
import { Cinzel, Cormorant_Garamond, Inter } from "next/font/google";
import "./globals.css";

/** Inter para números e tabelas; Cormorant Garamond para títulos; Cinzel (romana, como o letreiro) só na marca. */
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const cormorant = Cormorant_Garamond({ subsets: ["latin"], weight: ["500", "600", "700"], variable: "--font-cormorant", display: "swap" });
const cinzel = Cinzel({ subsets: ["latin"], weight: ["500", "600"], variable: "--font-cinzel", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Cavour Hub", template: "%s · Cavour Hub" },
  description: "Gestão do ecossistema Cavour",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0a0f1c" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={`${inter.variable} ${cormorant.variable} ${cinzel.variable}`}>
      <body>{children}</body>
    </html>
  );
}
