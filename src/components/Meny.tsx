"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const SIDOR = [["/", "Kupongen"], ["/sa-gick-det", "Så gick det"], ["/loften", "Löften"], ["/ligor", "Ligor"]] as const;

export function Meny() {
  const har = usePathname();
  return (
    <nav className="meny frost" aria-label="Huvudmeny">
      {SIDOR.map(([href, namn]) => (
        <Link key={href} href={href} aria-current={har === href || (href === "/sa-gick-det" && /^\/(kupong|fraga)\//.test(har)) ? "page" : undefined}>{namn}</Link>
      ))}
    </nav>
  );
}

export function Ljusvaxlare() {
  function vaxla() {
    const rot = document.documentElement;
    const morkt = (rot.dataset.tema ?? (matchMedia("(prefers-color-scheme: dark)").matches ? "morkt" : "ljust")) === "morkt";
    rot.dataset.tema = morkt ? "ljust" : "morkt";
    try { localStorage.setItem("tema", rot.dataset.tema); } catch {}
  }
  return (
    <button type="button" className="ljusvaxlare" onClick={vaxla} aria-label="Byt mellan ljust och mörkt läge">
      <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
        <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2" />
        <path d="M12 3 a9 9 0 0 1 0 18 z" fill="currentColor" />
      </svg>
    </button>
  );
}
