import type { Outcome } from "@/engine/types";
export const kr = (ore: number, decimals = false) =>
  (ore / 100).toLocaleString("sv-SE", { minimumFractionDigits: decimals ? 2 : 0, maximumFractionDigits: decimals ? 2 : 0 }) + " kr";
export const signedKr = (ore: number) => (ore > 0 ? "+" : "") + kr(ore);
export const oreKwh = (m: number) => (m / 1000).toLocaleString("sv-SE", { maximumFractionDigits: 1 }) + " öre/kWh";
export const isoDate = (d: Date) => d.toISOString().slice(0, 10);
export const isoOrNull = (d: Date | null | undefined) => (d ? isoDate(d) : null);
export const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Stockholm" });
export const longDate = (iso: string) =>
  new Date(iso + "T12:00:00Z").toLocaleDateString("sv-SE", { day: "numeric", month: "long", year: "numeric" });
export function age(d: Date | string, now = today()): string {
  const days = Math.max(0, Math.round((Date.parse(now) - Date.parse(typeof d === "string" ? d : isoDate(d))) / 86_400_000));
  return days === 0 ? "i dag" : days === 1 ? "i går" : `för ${days} dagar sedan`;
}
export const gb = (n: number | null) => (n === null ? "Obegränsad surf" : `${n} GB`);
export const range = (o: Outcome) => `${kr(o.low)} till ${kr(o.high)}`;
