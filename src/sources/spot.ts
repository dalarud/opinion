import { getJson, pool } from "./http";

/** Spotpriser från elprisetjustnu.se, ett snitt per månad, exkl. moms. */
export async function fetchMonth(zone: string, month: string, lastDay?: number): Promise<{ avgMilli: number; days: number }> {
  const [y, m] = month.split("-");
  const n = lastDay ?? new Date(Date.UTC(Number(y), Number(m), 0)).getUTCDate();
  const days = Array.from({ length: n }, (_, i) => String(i + 1).padStart(2, "0"));
  const avgs = (
    await pool(days, 6, (d) =>
      getJson<{ SEK_per_kWh: number }[]>(`https://www.elprisetjustnu.se/api/v1/prices/${y}/${m}-${d}_${zone}.json`)
        .then((r) => (r.length ? r.reduce((a, x) => a + x.SEK_per_kWh, 0) / r.length : null))
        .catch(() => null),
    )
  ).filter((x): x is number => x !== null);
  if (avgs.length < n * 0.8) throw new Error(`Spotpris saknas för ${n - avgs.length} av ${n} dagar i ${month}`);
  return { avgMilli: Math.round((avgs.reduce((a, b) => a + b, 0) / avgs.length) * 100_000), days: avgs.length };
}

/** De senaste hela månaderna, nyast först. */
export function recentMonths(today: string, count: number): string[] {
  const [y, m] = today.split("-").map(Number);
  return Array.from({ length: count }, (_, i) => new Date(Date.UTC(y, m - 2 - i, 1)).toISOString().slice(0, 7));
}
