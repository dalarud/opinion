/** All tid i Folkfacit är svensk tid. Servern avgör, aldrig användarens enhet. */
export const ZON = "Europe/Stockholm";

const delar = new Intl.DateTimeFormat("en-GB", {
  timeZone: ZON, hourCycle: "h23",
  year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
});

/** Hur många ms svensk tid ligger före UTC vid ett givet ögonblick. */
function forskjutning(t: Date): number {
  const d = Object.fromEntries(delar.formatToParts(t).map((p) => [p.type, Number(p.value)]));
  const somUtc = Date.UTC(d.year!, d.month! - 1, d.day!, d.hour!, d.minute!, d.second!);
  return somUtc - Math.floor(t.getTime() / 1000) * 1000;
}

/** Gör om ett svenskt klockslag till ett exakt ögonblick, även runt sommartid. */
export function svenskTid(ar: number, manad: number, dag: number, timme = 0, minut = 0): Date {
  const vagg = Date.UTC(ar, manad - 1, dag, timme, minut);
  const gissning = vagg - forskjutning(new Date(vagg));
  return new Date(vagg - forskjutning(new Date(gissning)));
}

/** Kalenderdatum (som UTC-midnatt) för måndagen i en ISO-vecka. */
function mandag(ar: number, vecka: number): Date {
  const fjarde = new Date(Date.UTC(ar, 0, 4));
  const veckodag = (fjarde.getUTCDay() + 6) % 7;
  return new Date(Date.UTC(ar, 0, 4 - veckodag + (vecka - 1) * 7));
}

/** Har året en sådan ISO-vecka? Vecka 53 finns bara vissa år. */
export function finnsVecka(ar: number, vecka: number): boolean {
  if (!Number.isInteger(ar) || !Number.isInteger(vecka) || ar < 2026 || ar > 2100 || vecka < 1 || vecka > 53) return false;
  return vecka < 53 || mandag(ar, 53).getTime() < mandag(ar + 1, 1).getTime();
}

export type Veckotider = { oppnar: Date; laser: Date; klar: Date };

/** Öppnar torsdag 12.00 veckan före, låses måndag 08.00, klar söndag 20.00. */
export function veckotider(ar: number, vecka: number): Veckotider {
  const m = mandag(ar, vecka);
  const vid = (plusDagar: number, timme: number) => {
    const d = new Date(m.getTime() + plusDagar * 86_400_000);
    return svenskTid(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), timme);
  };
  return { oppnar: vid(-4, 12), laser: vid(0, 8), klar: vid(6, 20) };
}

export function arOppen(t: { oppnar: Date; laser: Date }, nu: Date): boolean {
  return nu >= t.oppnar && nu < t.laser;
}

/** "11–17 januari" eller "28 december–3 januari" */
export function veckospann(ar: number, vecka: number): string {
  const a = mandag(ar, vecka);
  const b = new Date(a.getTime() + 6 * 86_400_000);
  const man = (d: Date) => new Intl.DateTimeFormat("sv-SE", { month: "long", timeZone: "UTC" }).format(d);
  return man(a) === man(b)
    ? `${a.getUTCDate()}–${b.getUTCDate()} ${man(b)}`
    : `${a.getUTCDate()} ${man(a)}–${b.getUTCDate()} ${man(b)}`;
}

/** "söndag 10 januari 20.30" */
export function klockslag(t: Date): string {
  const dag = new Intl.DateTimeFormat("sv-SE", { timeZone: ZON, weekday: "long", day: "numeric", month: "long" }).format(t);
  const tid = new Intl.DateTimeFormat("sv-SE", { timeZone: ZON, hour: "2-digit", minute: "2-digit" }).format(t);
  return `${dag} ${tid.replace(":", ".")}`;
}

/** "2027-01-10" i svensk tid. Går att jämföra med datum från databasen. */
export function dagIDag(t: Date): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: ZON, year: "numeric", month: "2-digit", day: "2-digit" }).format(t);
}

/** "14 januari 2027" från "2027-01-14" */
export function langtDatum(dag: string): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" }).format(new Date(`${dag}T00:00:00Z`));
}

/** "14 januari" */
export function datum(t: Date): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: ZON, day: "numeric", month: "long" }).format(t);
}

/** Närmaste vecka som inte har börjat och inte redan finns i listan. */
export function nastaVecka(nu: Date, finns: { ar: number; vecka: number }[]): { ar: number; vecka: number } {
  let ar = Number(dagIDag(nu).slice(0, 4));
  let vecka = 1;
  while (veckotider(ar, vecka).laser <= nu || finns.some((f) => f.ar === ar && f.vecka === vecka)) {
    vecka++;
    if (!finnsVecka(ar, vecka)) { ar++; vecka = 1; }
  }
  return { ar, vecka };
}
