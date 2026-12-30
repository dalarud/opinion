import type { CashbackClaim, Contract } from "@prisma/client";
import { addDays } from "@/engine/dates";
import type { Plan } from "@/engine/types";
import { isoDate, kr, shortDate } from "./format";
import { claimDeadline, currentContracts } from "./plan";

export type Reminder = { key: string; date: string; title: string; text: string; kind: "bindning" | "kampanj" | "pris" | "cashback" | "plan" | "lag"; href: string };

/** Sista dagen för anvisade elavtal enligt lagen (2026:1282). */
export const ASSIGNED_ENDS = "2027-06-30";

export function reminders(contracts: Contract[], claims: CashbackClaim[], plan: Plan | null, today: string): Reminder[] {
  const out: Reminder[] = [];
  const late = (d: string) => (d < today ? today : d);
  for (const c of currentContracts(contracts, today)) {
    const name = `${c.label}: ${c.provider}`;
    const href = "/avtal";
    if (c.bindingUntil && isoDate(c.bindingUntil) >= today) {
      const end = isoDate(c.bindingUntil);
      const notice = addDays(end, -c.noticeDays - 7);
      out.push({ key: `uppsagning-${c.id}-${end}`, date: late(notice), kind: "bindning", href, title: `Säg upp i tid. ${name}`,
        text: `Bindningstiden slutar ${shortDate(end, today)} och uppsägningstiden är ${c.noticeDays} dagar. Annars kan avtalet förlängas.` });
      out.push({ key: `bindning-${c.id}-${end}`, date: end, kind: "bindning", href, title: `Bindningstiden slutar. ${name}`, text: "Nu kan du byta utan avgift." });
    }
    if (c.campaignUntil && isoDate(c.campaignUntil) >= today) {
      const end = isoDate(c.campaignUntil);
      out.push({ key: `kampanj-${c.id}-${end}`, date: late(addDays(end, -30)), kind: "kampanj", href, title: `Kampanjpriset slutar ${shortDate(end, today)}. ${name}`,
        text: `Sedan kostar det ${kr(c.feeOre)} i månaden.` });
    }
    if (c.newFeeFrom && c.newFeeOre !== null && isoDate(c.newFeeFrom) >= today)
      out.push({ key: `pris-${c.id}-${isoDate(c.newFeeFrom)}`, date: late(addDays(isoDate(c.newFeeFrom), -c.noticeDays - 7)), kind: "pris", href,
        title: `Priset ändras ${shortDate(isoDate(c.newFeeFrom), today)}. ${name}`, text: `Från ${kr(c.feeOre)} till ${kr(c.newFeeOre)} i månaden.` });
    if (c.fixedUntil && isoDate(c.fixedUntil) >= today && isoDate(c.fixedUntil) !== (c.bindingUntil && isoDate(c.bindingUntil))) {
      const end = isoDate(c.fixedUntil);
      out.push({ key: `fast-${c.id}-${end}`, date: late(addDays(end, -60)), kind: "pris", href, title: `Fast elpris slutar ${shortDate(end, today)}. ${name}`, text: "Välj nytt avtal innan, så slipper du ett dyrt standardpris." });
    }
    if (c.assigned && today <= ASSIGNED_ENDS)
      out.push({ key: `anvisat-${c.id}`, date: today, kind: "lag", href: "/", title: `Du har ett anvisat elavtal. ${name}`,
        text: `Anvisade avtal är ofta dyra och upphör efter ${shortDate(ASSIGNED_ENDS, today)}. Uppsägningstiden är högst 14 dagar.` });
  }
  const approved = claims.filter((c) => c.status === "GODKAND");
  if (approved.length)
    out.push({ key: `ut-${approved.map((c) => c.id.slice(-6)).sort().join("-")}`.slice(0, 180), date: today, kind: "cashback", href: "/cashback",
      title: `Ta ut godkänd cashback: ${kr(approved.reduce((a, c) => a + c.amountOre, 0))}`, text: `${[...new Set(approved.map((c) => c.provider))].join(", ")}. Har du redan tagit ut pengarna? Markera dem som utbetalda.` });
  for (const c of claims) {
    const href = "/cashback";
    const name = `${c.site}: ${c.provider}, ${kr(c.amountOre)}`;
    const deadline = claimDeadline(c);
    if (c.status === "FORVANTAD") {
      out.push({ key: `reg-${c.id}`, date: late(addDays(isoDate(c.orderedAt), 7)), kind: "cashback", href, title: `Syns köpet? ${name}`, text: `Kontrollera att ${c.site} har registrerat köpet.` });
      if (deadline && deadline >= today)
        out.push({ key: `frist-${c.id}`, date: late(addDays(deadline, -21)), kind: "cashback", href, title: `Anmäl saknad cashback senast ${shortDate(deadline, today)}. ${name}`, text: "Ett färdigt mejl finns på sidan Cashback." });
    }
    if (c.status === "REGISTRERAD")
      out.push({ key: `godk-${c.id}`, date: late(addDays(isoDate(c.orderedAt), (c.approvalDays ?? 90) + 14)), kind: "cashback", href, title: `Är cashbacken godkänd? ${name}`, text: `Den brukar vara godkänd efter ${c.approvalDays ?? 90} dagar.` });
  }
  for (const s of plan?.slots ?? [])
    for (const [i, step] of s.steps.entries())
      out.push({ key: `steg-${s.slotId}-${step.offerId}-${step.startDate.slice(0, 7)}`, date: step.orderDate, kind: "plan",
        href: i === 0 && !step.preliminary ? `/guide/${encodeURIComponent(s.slotId)}` : `/forslag/${encodeURIComponent(s.slotId)}`,
        title: `${step.preliminary ? "Kontrollera och byt" : "Beställ"}: ${s.label} till ${step.provider}`, text: `${step.name}. Start ${shortDate(step.startDate, today)}.` });
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.key.localeCompare(b.key));
}

const esc = (s: string) => s.replace(/([\\;,])/g, "\\$1").replace(/\n/g, "\\n");
/** RFC 5545: rader får vara högst 75 byte. */
function fold(line: string): string {
  const out: string[] = [];
  let cur = "";
  for (const ch of line) {
    if (Buffer.byteLength(cur + ch) > (out.length ? 74 : 75)) { out.push(cur); cur = ""; }
    cur += ch;
  }
  return [...out, cur].join("\r\n ");
}

export function toIcs(items: Reminder[], stamp: Date): string {
  const s = stamp.toISOString().replace(/[-:]|\.\d+/g, "");
  const events = items.flatMap((r) => [
    "BEGIN:VEVENT", `UID:${r.key}@avtalsagenten`, `DTSTAMP:${s}`, `DTSTART;VALUE=DATE:${r.date.replace(/-/g, "")}`,
    `DTEND;VALUE=DATE:${addDays(r.date, 1).replace(/-/g, "")}`, `SUMMARY:${esc(r.title)}`, `DESCRIPTION:${esc(r.text)}`,
    "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(r.title)}`, "TRIGGER:PT9H", "END:VALARM", "END:VEVENT",
  ]);
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Avtalsagenten//SV", "CALSCALE:GREGORIAN", "X-WR-CALNAME:Avtalsagenten", ...events, "END:VCALENDAR"].map(fold).join("\r\n") + "\r\n";
}
