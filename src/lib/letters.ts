import type { Contract, Offer } from "@prisma/client";
import { gb, kr, oreKwh, today } from "./format";

/** Pris och villkor i klartext, så att bolaget kan kontrollera erbjudandet. */
export function offerLine(o: Offer): string {
  const energy = o.energyMilli !== null ? ` och ${o.energyType === "fixed" ? "fast elpris" : "påslag"} ${oreKwh(o.energyMilli)}` : "";
  const deal = o.campaignMonths && o.campaignFeeOre !== null ? `${kr(o.campaignFeeOre)} per månad i ${o.campaignMonths} månader, sedan ` : "";
  return `${o.provider}, ${o.name}${o.category === "mobil" && !/GB|surf/i.test(o.name) ? ` (${gb(o.dataGb).toLowerCase()})` : ""}: ${deal}${kr(o.feeOre)} per månad${energy}`;
}

/** Snitt per månad i öre under ett år, för att kunna säga ett konkret pris. */
export const firstYearFee = (o: Offer) =>
  Math.round(((o.campaignFeeOre ?? o.feeOre) * Math.min(12, o.campaignMonths ?? 0) + o.feeOre * (12 - Math.min(12, o.campaignMonths ?? 0))) / 12);

export function challenge(c: Contract, o: Offer): { subject: string; body: string } {
  const target = c.category === "mobil" ? Math.floor(firstYearFee(o) / 1000) * 1000 : 0;
  return {
    subject: `Kan ni ge mig ett bättre pris? ${c.label}`,
    body: ["Hej!", "", `Jag är kund hos er i dag och betalar ${kr(c.feeOre)} per månad i ordinarie pris${c.category === "el" && c.energyMilli !== null ? ` och ${c.energyType === "fixed" ? "fast elpris" : "påslag"} ${oreKwh(c.energyMilli)}` : ""}.`, "Jag har hittat ett annat erbjudande:", offerLine(o), o.url, "",
      target > 0 && target < c.feeOre ? `Kan ni ge mig ${kr(target)} per månad i minst tolv månader, utan ny bindningstid? Då stannar jag gärna.` : "Kan ni matcha det i minst tolv månader, utan ny bindningstid? Då stannar jag gärna.",
      "", "Svara gärna skriftligt med pris, hur länge det gäller och eventuell bindningstid.", "", "Hälsningar,", "[ditt namn och kundnummer]"].join("\n"),
  };
}
export function cancellation(c: Contract): { subject: string; body: string } {
  const bound = c.bindingUntil && c.bindingUntil.toISOString().slice(0, 10) > today();
  return {
    subject: `Uppsägning av avtal: ${c.label}`,
    body: ["Hej!", "", `Jag säger upp mitt avtal hos ${c.provider} så att det upphör ${bound ? "när bindningstiden är slut" : "så snart som möjligt"}.`,
      "Bekräfta skriftligt vilken dag avtalet upphör och om det tillkommer någon kostnad.", "", "Hälsningar,", "[ditt namn och kundnummer]"].join("\n"),
  };
}
