import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { giltigSession, MINSTA_LOSENORD } from "./inloggning";

export const REDAKTIONSKAKA = "folkfacit_redaktion";

/**
 * Lösenordet kommer från REDAKTION_LOSENORD. Bara vid utveckling på den egna
 * datorn finns ett standardvärde. Annars är redaktionen stängd tills det är satt.
 */
export function redaktionslosen(): string | null {
  const l = process.env.REDAKTION_LOSENORD;
  if (l) return l.length >= MINSTA_LOSENORD ? l : null;
  return process.env.NODE_ENV === "development" && !process.env.DATABASE_URL ? "testa-redaktionen" : null;
}

export async function arRedaktor(): Promise<boolean> {
  const losen = redaktionslosen();
  return losen !== null && giltigSession(losen, (await cookies()).get(REDAKTIONSKAKA)?.value, Date.now());
}

/** Anropas först på varje sida och i varje åtgärd i redaktionen. */
export async function kravRedaktor(): Promise<void> {
  if (!(await arRedaktor())) redirect("/redaktion/logga-in");
}

export const heltal = (s: string): number | null => (/^[1-9]\d{0,8}$/.test(s) ? Number(s) : null);
