import type { Metadata, Viewport } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Nav, ServiceWorker } from "@/components/client";
import "./globals.css";

export const metadata: Metadata = { title: { default: "Avtalsagenten", template: "%s | Avtalsagenten" }, description: "Hittar den kombination av el- och mobilavtal som ger dig mest över.", appleWebApp: { capable: true, title: "Avtalsagenten" }, icons: { apple: "/icon-192.png" }, referrer: "no-referrer", robots: { index: false, follow: false } };
export const viewport: Viewport = { themeColor: "#ffffff", viewportFit: "cover" };
export const dynamic = "force-dynamic";

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="sv" data-scroll-behavior="smooth">
      <body>
        <a href="#innehall" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-20 focus:bg-white focus:p-3">Hoppa till innehållet</a>
        <header className="border-b border-line bg-white">
          <div className="mx-auto flex max-w-3xl items-center justify-between px-5 pt-3 pb-2">
            <Link href="/" className="py-1 text-lg font-bold tracking-tight">Avtalsagenten</Link>
            <Link href="/installningar" className="flex min-h-11 items-center font-semibold text-soft hover:text-ink">Inställningar</Link>
          </div>
          <Nav />
        </header>
        <main id="innehall" className="mx-auto max-w-3xl px-5 pt-7 pb-10">{children}</main>
        <footer className="mx-auto max-w-3xl px-5 pb-28 text-base text-soft sm:pb-10">
          <p>Planen rangordnas efter vad du får över. <Link href="/om" className="text-brand underline">Så räknar vi och så hanterar vi dina uppgifter</Link></p>
        </footer>
        <ServiceWorker />
      </body>
    </html>
  );
}
