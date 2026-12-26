import { createHmac, scryptSync, timingSafeEqual } from "node:crypto";

/** Sessionen är en sluttid som är signerad med lösenordet. Byter man lösenord loggas alla ut. */
export const MINSTA_LOSENORD = 16;
export const SESSION_TIMMAR = 12;

let cache: { losen: string; nyckel: Buffer } | undefined;
function nyckel(losen: string): Buffer {
  if (cache?.losen !== losen) cache = { losen, nyckel: scryptSync(losen, "folkfacit-redaktion", 32) };
  return cache.nyckel;
}
const signera = (losen: string, text: string) => createHmac("sha256", nyckel(losen)).update(text).digest();

export function rattLosenord(losen: string, forsok: string): boolean {
  return timingSafeEqual(signera(losen, `losen:${losen}`), signera(losen, `losen:${forsok}`));
}

export function skapaSession(losen: string, nuMs: number): string {
  const slut = String(nuMs + SESSION_TIMMAR * 3_600_000);
  return `${slut}.${signera(losen, `session:${slut}`).toString("hex")}`;
}

export function giltigSession(losen: string, varde: string | undefined, nuMs: number): boolean {
  const m = /^(\d{13})\.([0-9a-f]{64})$/.exec(varde ?? "");
  if (!m || Number(m[1]) <= nuMs) return false;
  return timingSafeEqual(Buffer.from(m[2]!, "hex"), signera(losen, `session:${m[1]}`));
}
