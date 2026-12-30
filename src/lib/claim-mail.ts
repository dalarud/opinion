import type { CashbackClaim } from "@prisma/client";
import { isoDate, kr } from "./format";

export function claimMail(c: Pick<CashbackClaim, "site" | "provider" | "amountOre" | "orderedAt" | "orderRef" | "status">): { subject: string; body: string } {
  const seen = c.status === "REGISTRERAD";
  const problem = seen
    ? "Köpet är registrerat hos er, men cashbacken har inte godkänts trots att den normala tiden har gått."
    : "Köpet har inte registrerats på mitt konto, trots att jag gick via er länk.";
  return {
    subject: `Saknad cashback: ${c.provider}, köp ${isoDate(c.orderedAt)}`,
    body: [
      "Hej!", "",
      `Jag saknar cashback för ett köp hos ${c.provider}.`, problem, "",
      `Butik: ${c.provider}`, `Köpdatum: ${isoDate(c.orderedAt)}`,
      `Ordernummer: ${c.orderRef || "[fyll i ordernummer]"}`, `Förväntad cashback: ${kr(c.amountOre)}`, "",
      "Jag bifogar orderbekräftelsen. Kan ni undersöka köpet och registrera cashbacken?",
      "Om ni nekar vill jag veta vilket villkor det beror på.", "",
      "Hälsningar,", "[ditt namn]",
    ].join("\n"),
  };
}
