import type { Metadata } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import { AuthProvider } from "../components/auth-provider";
import { CatalogProvider } from "../components/catalog-provider";
import "./globals.css";

const manrope = localFont({ src: "./fonts/manrope.woff2", weight: "400 800", variable: "--type-ui" });
const fraunces = localFont({
  src: [
    { path: "./fonts/fraunces.woff2", weight: "500", style: "normal" },
    { path: "./fonts/fraunces-italic.woff2", weight: "500", style: "italic" },
  ],
  variable: "--type-editorial",
  adjustFontFallback: "Times New Roman",
});

export const metadata: Metadata = {
  title: "INFINITY-CHAPTER — Historias sin final",
  description: "Un espacio para descubrir historias y compartir el gusto por la lectura.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es" className={`${manrope.variable} ${fraunces.variable}`}>
      <body><AuthProvider><CatalogProvider>{children}</CatalogProvider></AuthProvider></body>
    </html>
  );
}
