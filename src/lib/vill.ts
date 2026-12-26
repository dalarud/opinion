import type { Val } from "./rattning";

export const VILLVAL = ["ja", "nej", "vet_inte"] as const;
export type Vill = (typeof VILLVAL)[number];
export const VILLTEXT: Record<Vill, string> = { ja: "Ja", nej: "Nej", vet_inte: "Vet inte" };

export const MINST_VILL = 100;
export const MINST_GRUPP = 30;

export type Raknare = { vill: Vill; tror: Val; antal: number };

export type Villresultat =
  | { visas: false }
  | {
      visas: true;
      antal: number;
      fordelning: Record<Vill, number>;
      /** Andel i varje grupp som tror att det blir av. Null om någon grupp är för liten. */
      onsketankande: { villJa: number; ovriga: number } | null;
    };

/**
 * Gör om räknarna till det som får visas. Under gränserna lämnar inget
 * antal den här funktionen, så att gränssnittet inte kan råka visa det.
 */
export function villresultat(raknare: Raknare[], blirAv: Val): Villresultat {
  const fordelning: Record<Vill, number> = { ja: 0, nej: 0, vet_inte: 0 };
  let jaTror = 0;
  let ovrigaTror = 0;
  for (const r of raknare) {
    fordelning[r.vill] += r.antal;
    if (r.tror !== blirAv) continue;
    if (r.vill === "ja") jaTror += r.antal;
    else ovrigaTror += r.antal;
  }
  const antal = fordelning.ja + fordelning.nej + fordelning.vet_inte;
  if (antal < MINST_VILL) return { visas: false };
  const ovriga = antal - fordelning.ja;
  const nog = fordelning.ja >= MINST_GRUPP && ovriga >= MINST_GRUPP;
  return {
    visas: true,
    antal,
    fordelning,
    onsketankande: nog
      ? { villJa: Math.round((jaTror * 100) / fordelning.ja), ovriga: Math.round((ovrigaTror * 100) / ovriga) }
      : null,
  };
}
