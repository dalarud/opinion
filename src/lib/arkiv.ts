import { and, asc, count, desc, eq, inArray, lte, sql } from "drizzle-orm";
import type { Db } from "@/db/lokal";
import { amne as amneEnum, facit, fragor, kuponger, rattelser, svarsval, trorSvar, uppfoljningar } from "@/db/schema";
import { byggKupongvy, type Kupongvy, type Rad, type Radresultat } from "./kupong";

export const AMNEN = amneEnum.enumValues;
export type Amne = (typeof AMNEN)[number];
export const arAmne = (s: unknown): s is Amne => AMNEN.includes(s as Amne);

export const PER_SIDA = 39;
export type Arkivrad = { slug: string; fraga: string; amne: Amne; ar: number; vecka: number; blev: string | null; andel: number | null; testdata: boolean };

const synlig = (nu: Date, visaUtkast: boolean) =>
  and(lte(kuponger.laser, nu), visaUtkast ? undefined : eq(kuponger.status, "publicerad"));

/** Alla avgjorda frågor, nyast först. Hämtar en rad extra för att veta om det finns fler. */
export async function hamtaArkiv(db: Db, nu: Date, visaUtkast: boolean, f: { sok?: string; amne?: Amne; sida?: number }) {
  const rader = await db.select({
    id: fragor.id, slug: fragor.slug, fraga: fragor.fraga, amne: fragor.amne, ar: kuponger.ar, vecka: kuponger.vecka,
    testdata: kuponger.testdata, ratt: facit.ratt, blev: svarsval.text,
  }).from(facit)
    .innerJoin(fragor, eq(fragor.id, facit.fragaId))
    .innerJoin(kuponger, eq(kuponger.id, fragor.kupongId))
    .leftJoin(svarsval, and(eq(svarsval.fragaId, fragor.id), eq(svarsval.val, facit.ratt)))
    .where(and(
      synlig(nu, visaUtkast),
      f.amne ? eq(fragor.amne, f.amne) : undefined,
      f.sok ? sql`(position(lower(${f.sok}) in lower(${fragor.fraga})) > 0 or position(lower(${f.sok}) in lower(coalesce(${facit.vadHande}, ''))) > 0)` : undefined,
    ))
    .orderBy(desc(kuponger.oppnar), asc(fragor.nummer))
    .limit(PER_SIDA + 1).offset(((f.sida ?? 1) - 1) * PER_SIDA);

  const sida = rader.slice(0, PER_SIDA);
  const antal = sida.length === 0 ? [] : await db.select({ id: trorSvar.fragaId, val: trorSvar.val, n: count() }).from(trorSvar)
    .where(inArray(trorSvar.fragaId, sida.map((r) => r.id))).groupBy(trorSvar.fragaId, trorSvar.val);
  return {
    fler: rader.length > PER_SIDA,
    rader: sida.map(({ id, ratt, ...r }): Arkivrad => {
      const har = antal.filter((a) => a.id === id);
      const total = har.reduce((s, a) => s + a.n, 0);
      const ratta = har.find((a) => a.val === ratt)?.n ?? 0;
      return { ...r, andel: ratt && total > 0 ? Math.round((ratta * 100) / total) : null };
    }),
  };
}

export type Fragevy = { kupong: Kupongvy; rad: Rad; res: Radresultat; senare: { datum: string; text: string; kallaUrl: string | null }[]; rattelser: { datum: string; text: string }[] };

export async function hamtaFraga(db: Db, slug: string, deltagareId: string | null, nu: Date, visaUtkast: boolean): Promise<Fragevy | null> {
  const [t] = await db.select({ fragaId: fragor.id, kupong: kuponger }).from(fragor)
    .innerJoin(kuponger, eq(kuponger.id, fragor.kupongId))
    .where(and(eq(fragor.slug, slug), lte(kuponger.oppnar, nu), visaUtkast ? undefined : eq(kuponger.status, "publicerad")));
  if (!t) return null;
  const kupong = await byggKupongvy(db, t.kupong, deltagareId, nu);
  const senare = await db.select({ datum: uppfoljningar.datum, text: uppfoljningar.text, kallaUrl: uppfoljningar.kallaUrl })
    .from(uppfoljningar).where(eq(uppfoljningar.fragaId, t.fragaId)).orderBy(asc(uppfoljningar.datum));
  const ratt = await db.select({ datum: rattelser.datum, text: rattelser.text }).from(rattelser).where(eq(rattelser.fragaId, t.fragaId)).orderBy(asc(rattelser.id));
  return { kupong, rad: kupong.rader.find((r) => r.id === t.fragaId)!, res: kupong.resultat[t.fragaId]!, senare, rattelser: ratt };
}

/** "ja", "dyrare": svaret så att det går att läsa mitt i en mening. */
export function blevText(rad: Rad, res: Radresultat): string | null {
  const f = res.facit;
  return f && !f.struken ? (rad.val.find((v) => v.val === f.ratt)?.text ?? null) : null;
}
export const gemen = (s: string) => s.charAt(0).toLocaleLowerCase("sv-SE") + s.slice(1);
