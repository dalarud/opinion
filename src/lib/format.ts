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
export const gb = (n: number | null) => (n === null ? "Obegränsad surf" : `${n.toLocaleString("sv-SE")} GB`);
export const shortDate = (iso: string, now = today()) =>
  new Date(iso + "T12:00:00Z").toLocaleDateString("sv-SE", { day: "numeric", month: "long", ...(iso.slice(0, 4) === now.slice(0, 4) ? {} : { year: "numeric" }) });
export const range = (o: Outcome) => `${kr(o.low)} och ${kr(o.high)}`;

type Priced = { category: string; feeOre: number; energyType: string | null; energyMilli: number | null; campaignFeeOre: number | null; campaignUntil: Date | null };
/** Vad avtalet kostar nu, i en mening. */
export function priceLine(c: Priced, now = today()): string {
  const deal = c.campaignFeeOre !== null && c.campaignUntil && isoDate(c.campaignUntil) > now;
  const energy = c.category !== "el" || c.energyMilli === null ? "" : ` plus ${oreKwh(c.energyMilli).replace("/kWh", "")} per kWh`;
  return deal ? `${kr(c.campaignFeeOre!)} per månad till ${shortDate(isoDate(c.campaignUntil!), now)}, sedan ${kr(c.feeOre)}` : `${kr(c.feeOre)} per månad${energy}`;
}
