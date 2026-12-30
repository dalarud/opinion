export const DAY = 86_400_000;
const parse = (iso: string) => new Date(iso + "T00:00:00Z");
export const iso = (d: Date) => d.toISOString().slice(0, 10);

export function addDays(date: string, days: number): string {
  return iso(new Date(parse(date).getTime() + days * DAY));
}

/** Lägger till månader och stannar vid månadens sista dag (31 jan + 1 = 28 feb). */
export function addMonths(date: string, months: number): string {
  const d = parse(date);
  const day = d.getUTCDate();
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, 1));
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  t.setUTCDate(Math.min(day, last));
  return iso(t);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((parse(to).getTime() - parse(from).getTime()) / DAY);
}

/** Hela månader från `from` till `to`, avrundat uppåt. Aldrig negativt. */
export function monthsUntil(from: string, to: string): number {
  if (to <= from) return 0;
  let n = 0;
  while (addMonths(from, n) < to) n++;
  return n;
}
