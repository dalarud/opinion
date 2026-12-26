import type { CSSProperties } from "react";

/** Allt handskrivet: kryss, R, ringar och poäng. Rena SVG-linjer, inget typsnitt. */

const KRYSS = [
  { d: ["M11 12 C19 20 28 29 38 37", "M37 10 C29 19 19 28 10 39"], v: -3 },
  { d: ["M9 10 C18 21 30 28 39 39", "M39 12 C27 20 20 31 11 37"], v: 4 },
  { d: ["M12 9 C18 18 27 30 36 40", "M40 13 C30 19 18 30 8 36"], v: 2 },
  { d: ["M10 14 C20 19 31 30 40 36", "M35 8 C30 20 20 30 13 40"], v: -5 },
];

/** Ditt kryss i blå kulspets. Samma rad får alltid samma variant. */
export function Kryss({ rad, ritas = false }: { rad: number; ritas?: boolean }) {
  const { d, v } = KRYSS[rad % KRYSS.length]!;
  return (
    <svg className={`kryss ${ritas ? "kryss-ritas" : ""}`} viewBox="0 0 48 48" aria-hidden="true">
      <g transform={`rotate(${v} 24 24)`}>
        {d.map((p, i) => <path key={p} d={p} pathLength={1} style={{ "--n": i } as CSSProperties} />)}
      </g>
    </svg>
  );
}

/** Lärarens R. */
export function R() {
  return (
    <svg className="rod-linje r" viewBox="0 0 34 38" aria-hidden="true">
      <path pathLength={1} d="M9 4 C8 14 7 25 5 35" />
      <path pathLength={1} style={{ "--n": 1 } as CSSProperties} d="M3 8 C13 0 28 2 27 11 C26 18 16 20 8 20 C16 22 22 28 31 34" />
    </svg>
  );
}

export function Facitring() {
  return (
    <svg className="rod-linje facitring" viewBox="0 0 60 60" aria-hidden="true">
      <path pathLength={1} d="M39 5 C23 0 5 11 4 29 C3 47 17 57 32 56 C48 55 57 42 56 27 C55 12 42 3 26 5" />
    </svg>
  );
}

const TECKEN: Record<string, string[]> = {
  "0": ["M10 2 C3 3 2 10 2 17 C2 25 5 30 10 30 C16 30 18 23 18 15 C18 7 15 2 9 3"],
  "1": ["M5 9 L12 2 C12 12 11 21 11 30"],
  "2": ["M3 9 C4 3 9 1 13 3 C18 6 16 13 11 18 L2 29 C8 28 13 28 18 28"],
  "3": ["M3 5 C8 0 17 2 15 9 C14 13 10 14 7 14 C13 14 18 17 17 23 C15 31 6 32 2 26"],
  "4": ["M11 2 C8 9 5 15 2 20 C8 20 13 19 18 19", "M14 11 C13 18 13 24 12 31"],
  "5": ["M16 3 L6 3 L4 14 C10 11 17 14 17 21 C17 29 8 32 2 27"],
  "6": ["M14 2 C7 6 2 14 2 21 C2 28 7 31 11 30 C17 29 18 20 13 17 C9 15 4 17 3 22"],
  "7": ["M2 4 L17 3 C12 11 9 20 8 30"],
  "8": ["M15 6 C12 0 3 2 4 8 C5 14 17 16 17 23 C17 31 3 32 3 24 C3 17 15 14 15 6"],
  "9": ["M16 9 C15 2 5 1 4 8 C3 15 13 17 16 9 C17 17 14 25 9 30"],
  a: ["M14 17 C9 13 3 17 3 23 C3 29 8 31 12 26 L14 16 C13 22 13 30 18 28"],
  v: ["M2 15 C4 20 6 25 8 29 C10 24 13 19 15 14"],
};

/** Poängen i rött, inringad som ett provbetyg. */
export function Provbetyg({ ratt, av }: { ratt: number; av: number }) {
  const linjer: { d: string; x: number }[] = [];
  let x = 16;
  for (const t of `${ratt} av ${av}`) {
    if (t === " ") { x += 9; continue; }
    for (const d of TECKEN[t]!) linjer.push({ d, x });
    x += 23;
  }
  const b = x + 12;
  return (
    <svg className="rod-linje betyg" viewBox={`0 0 ${b} 64`} style={{ aspectRatio: `${b} / 64` }} aria-hidden="true">
      {linjer.map(({ d, x: dx }, i) => (
        <path key={i} d={d} pathLength={1} transform={`translate(${dx} 16)`} style={{ "--n": i } as CSSProperties} />
      ))}
      <path
        pathLength={1}
        style={{ "--n": linjer.length + 1 } as CSSProperties}
        d={`M${b * 0.62} 5 C${b * 0.3} -1 4 10 3 31 C2 53 ${b * 0.25} 62 ${b * 0.52} 61 C${b * 0.8} 60 ${b - 3} 50 ${b - 3} 31 C${b - 4} 12 ${b * 0.72} 3 ${b * 0.42} 5`}
      />
    </svg>
  );
}
