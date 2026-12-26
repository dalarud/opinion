import { useId, type CSSProperties } from "react";
import { pennstreck } from "@/lib/penna";

/** Allt handskrivet: kryss, R, ringar och poäng. Ritade SVG-streck, inget typsnitt. */

type Streck = { mitt: string; form: string; bredd: number };
const streck = (bredd: number, ...linjer: string[]): Streck[] => linjer.map((mitt) => ({ mitt, bredd, form: pennstreck(mitt, bredd) }));

/** Strecket ritas fram genom en mask som följer pennans väg. */
function Linje({ s, nr, flytt }: { s: Streck; nr: number; flytt?: string }) {
  const id = useId();
  return (
    <g transform={flytt}>
      <mask id={id} maskUnits="userSpaceOnUse" x="-40" y="-40" width="400" height="200">
        <path className="strack" d={s.mitt} pathLength={1} style={{ "--n": nr, strokeWidth: s.bredd * 2.6 } as CSSProperties} />
      </mask>
      <path d={s.form} mask={`url(#${id})`} />
    </g>
  );
}

const KRYSS = [
  streck(4.6, "M7 9 C17 17 29 30 43 40", "M42 5 C32 17 19 29 5 44"),
  streck(4.6, "M5 7 C16 20 30 30 44 38", "M39 6 C29 16 17 31 9 45"),
  streck(4.6, "M9 5 C17 18 28 31 40 43", "M45 10 C32 17 17 29 3 39"),
  streck(4.6, "M6 11 C19 17 32 28 45 41", "M37 3 C31 18 19 31 8 44"),
];

/** Ditt kryss i blå kulspets. Samma rad får alltid samma variant. */
export function Kryss({ rad, ritas = false }: { rad: number; ritas?: boolean }) {
  return (
    <svg className={ritas ? "kryss kryss-ritas" : "kryss"} viewBox="0 0 48 48" aria-hidden="true">
      {KRYSS[rad % KRYSS.length]!.map((s, i) => <Linje key={i} s={s} nr={i} />)}
    </svg>
  );
}

export const RATT = [
  streck(4.4, "M12 5 C11 17 9 29 5 43", "M3 11 C12 1 33 0 32 12 C31 21 19 24 9 24 C20 26 30 34 45 41"),
  streck(4.4, "M11 6 C11 18 8 30 6 42", "M4 9 C15 0 34 3 31 14 C29 22 18 23 9 23 C19 27 29 35 42 43"),
  streck(4.4, "M13 4 C11 16 10 28 7 43", "M2 12 C10 2 31 -1 33 10 C34 20 20 24 10 25 C21 26 33 33 47 38"),
];

/** Facits R. Tre varianter, så att marginalen ser skriven ut och inte stämplad. */
export function R({ rad }: { rad: number }) {
  return (
    <svg className="rod-linje r" viewBox="0 0 48 48" aria-hidden="true">
      {RATT[rad % RATT.length]!.map((s, i) => <Linje key={i} s={s} nr={i} />)}
    </svg>
  );
}

const RINGAR = [
  streck(3.4, "M41 6 C25 -2 4 9 3 30 C2 49 18 60 34 58 C51 56 60 41 57 25 C54 9 38 1 20 8"),
  streck(3.4, "M37 3 C18 1 2 15 3 33 C5 51 21 60 38 57 C54 53 61 37 56 21 C51 8 34 3 16 11"),
];

export function Facitring({ rad }: { rad: number }) {
  return (
    <svg className="rod-linje facitring" viewBox="0 0 60 60" aria-hidden="true">
      <Linje s={RINGAR[rad % RINGAR.length]![0]!} nr={0} />
    </svg>
  );
}

const TECKEN: Record<string, Streck[]> = {
  "0": streck(3.4, "M11 2 C3 2 1 10 2 18 C2 26 6 31 11 30 C17 29 19 22 18 14 C17 6 13 1 7 4"),
  "1": streck(3.4, "M3 10 C7 8 10 5 12 1 C12 11 11 21 9 31"),
  "2": streck(3.4, "M3 9 C4 2 11 0 14 4 C18 10 11 20 1 29 C8 27 14 28 20 29"),
  "3": streck(3.4, "M3 5 C8 -1 17 1 15 8 C14 13 10 14 6 14 C13 13 19 17 17 23 C15 31 6 33 1 27"),
  "4": streck(3.4, "M11 1 C8 9 5 15 1 21 C8 21 14 20 20 19", "M14 11 C13 18 13 25 11 33"),
  "5": streck(3.4, "M6 3 C5 7 5 10 4 14 C10 10 18 14 17 21 C16 29 7 32 1 28", "M5 3 C10 3 14 3 19 1"),
  "6": streck(3.4, "M15 1 C7 6 2 14 2 21 C2 28 7 32 12 30 C18 28 18 19 12 17 C8 16 4 19 3 24"),
  "7": streck(3.4, "M1 5 C7 5 13 4 18 2 C13 11 9 21 7 32", "M5 17 C9 17 13 16 17 15"),
  "8": streck(3.4, "M16 6 C12 -1 2 2 4 9 C6 15 18 16 17 24 C15 33 2 32 3 24 C4 17 15 14 17 4"),
  "9": streck(3.4, "M16 8 C14 0 4 1 3 8 C3 15 14 17 17 7 C17 16 14 25 8 32"),
  a: streck(3, "M14 17 C9 13 2 17 2 24 C3 31 11 30 14 18 C13 24 14 30 20 27"),
  v: streck(3, "M2 16 C4 21 6 26 8 30 C10 25 13 19 18 13"),
};

/** Poängens siffror och ringen runt dem. Används både på sidan och i delningsbilden. */
export function betygsform({ ratt, av }: { ratt: number; av: number }) {
  const linjer: { s: Streck; x: number; y: number }[] = [];
  let x = 20;
  for (const [i, t] of [...`${ratt} av ${av}`].entries()) {
    if (t === " ") { x += 8; continue; }
    for (const s of TECKEN[t]!) linjer.push({ s, x, y: 21 - i * 0.7 });
    x += 23;
  }
  const b = x + 16;
  const ring = streck(3.4, `M${b * 0.68} 6 C${b * 0.36} -3 5 9 3 36 C1 59 ${b * 0.25} 72 ${b * 0.55} 69 C${b * 0.84} 67 ${b} 52 ${b - 3} 31 C${b - 7} 9 ${b * 0.66} 1 ${b * 0.34} 10`)[0]!;
  return { linjer, ring, b };
}

/** Poängen i rött, inringad. */
export function Betyg(poang: { ratt: number; av: number }) {
  const { linjer, ring, b } = betygsform(poang);
  return (
    <svg className="rod-linje betyg" viewBox={`0 0 ${b} 74`} style={{ aspectRatio: `${b} / 74` }} aria-hidden="true">
      {linjer.map(({ s, x: dx, y }, i) => <Linje key={i} s={s} nr={i} flytt={`translate(${dx} ${y})`} />)}
      <Linje s={ring} nr={linjer.length + 1} />
    </svg>
  );
}

/** Rött penndrag under ordmärket. */
export const DRAG = streck(3.2, "M2 6 C22 2 46 3 66 4 C74 4 80 3 88 1")[0]!;
export function Understrykning() {
  return <svg viewBox="0 0 90 9" aria-hidden="true"><path d={DRAG.form} /></svg>;
}
