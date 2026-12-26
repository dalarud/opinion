import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import Link from "next/link";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { Bakgrund } from "@/components/Bakgrund";
import { Ljusvaxlare, Meny } from "@/components/Meny";
import { Understrykning } from "@/components/Penna";
import { Testrad } from "@/components/Testrad";
import { nu, testlage } from "@/lib/miljo";
import { klockslag } from "@/lib/tid";
import "./globals.css";

const grotesk = localFont({
  src: [
    { path: "../../node_modules/@fontsource/familjen-grotesk/files/familjen-grotesk-latin-500-normal.woff2", weight: "500" },
    { path: "../../node_modules/@fontsource/familjen-grotesk/files/familjen-grotesk-latin-700-normal.woff2", weight: "700" },
  ],
  variable: "--font-grotesk", display: "swap",
});
const atkinson = localFont({
  src: [
    { path: "../../node_modules/@fontsource/atkinson-hyperlegible-next/files/atkinson-hyperlegible-next-latin-400-normal.woff2", weight: "400" },
    { path: "../../node_modules/@fontsource/atkinson-hyperlegible-next/files/atkinson-hyperlegible-next-latin-500-normal.woff2", weight: "500" },
  ],
  variable: "--font-atkinson", display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.SAJT_URL ?? process.env.URL ?? "http://localhost:3000"),
  title: { default: "Folkfacit", template: "%s · Folkfacit" },
  description: "Tippa nästa vecka, säg vad du vill ska hända och se på söndag hur det gick.",
};
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#DBE5DF" },
    { media: "(prefers-color-scheme: dark)", color: "#141D19" },
  ],
};

// Körs före första målningen så att sidan inte blinkar i fel läge.
const TEMA = `try{var t=localStorage.getItem("tema");if(t==="ljust"||t==="morkt")document.documentElement.dataset.tema=t}catch(e){}`;

export default async function Layout({ children }: { children: ReactNode }) {
  await connection();
  return (
    <html lang="sv" className={`${grotesk.variable} ${atkinson.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: TEMA }} />
        <noscript><style>{".rattning{--dolt:0;--synligt:1}"}</style></noscript>
      </head>
      <body>
        <Bakgrund />
        <div className="marginal" aria-hidden="true" />
        <a href="#innehall" className="hoppa">Hoppa till innehållet</a>
        <header className="sidhuvud">
          <div>
            <Link href="/" className="ordmarke" aria-label="Folkfacit, till startsidan">
              <span className="folk">Folk</span>
              <span className="facit">facit<Understrykning /></span>
            </Link>
            <Meny />
            <Ljusvaxlare />
          </div>
        </header>
        <main id="innehall">{children}</main>
        <footer className="sidfot">
          {testlage() && <><Testrad klocka={klockslag(nu())} /><p className="testrad"><Link href="/redaktion">Till redaktionen</Link></p></>}
          <p>Gratis. Inga pengar, inga priser. <Link href="/om">Om Folkfacit</Link></p>
        </footer>
      </body>
    </html>
  );
}
