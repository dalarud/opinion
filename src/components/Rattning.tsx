"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { spara, useLagrat } from "./useLagrat";

/** 13 rader × 250 ms och sedan poängen. Samma tal används i globals.css. */
const TID_PER_RAD = 250;
const TID_POANG = 1400;

/**
 * Den stora stunden. Första gången en rättad kupong syns ritas facit rad för rad.
 * Själva ritandet sköts av CSS utifrån data-lage; här bestäms bara när.
 */
export function Rattning({ id, antalRader, fot, children }: { id: string; antalRader: number; fot: ReactNode; children: ReactNode }) {
  const nyckel = `rattad-${id}`;
  const sedd = useLagrat(nyckel);
  const ref = useRef<HTMLDivElement>(null);
  const [ritar, setRitar] = useState(false);
  const lage = sedd ? "klar" : ritar ? "ritar" : "vantar";

  useEffect(() => {
    if (sedd !== null || !ref.current) return;
    // Väntar tills arket syns. Ett ark som är dolt på mobil räknas aldrig som sett.
    const o = new IntersectionObserver(([e]) => { if (e?.isIntersecting) { setRitar(true); o.disconnect(); } });
    o.observe(ref.current);
    return () => o.disconnect();
  }, [sedd]);

  useEffect(() => {
    if (!ritar || sedd) return;
    const t = setTimeout(() => spara(nyckel, "1"), antalRader * TID_PER_RAD + TID_POANG);
    return () => clearTimeout(t);
  }, [ritar, sedd, nyckel, antalRader]);

  return (
    <div ref={ref} className="rattning" data-lage={lage} onClick={lage === "ritar" ? () => spara(nyckel, "1") : undefined}>
      {children}
      <div className="arkfot">
        {fot}
        <button
          type="button" className="textknapp mt-2"
          onClick={(e) => { e.stopPropagation(); setRitar(false); spara(nyckel, null); ref.current?.scrollIntoView(); }}
        >
          Visa rättningen igen
        </button>
      </div>
    </div>
  );
}
