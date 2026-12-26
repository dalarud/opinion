import { and, asc, eq, isNotNull, sql } from "drizzle-orm";
import type { Db } from "@/db/lokal";
import { fragor, loften, rattelser } from "@/db/schema";

export const STATUSTEXT = {
  vantar: "Väntar",
  infriat: "Infriat",
  delvis: "Delvis",
  inte_infriat: "Inte infriat",
  gar_inte_att_avgora: "Går inte att avgöra",
} as const;
export type Loftesstatus = keyof typeof STATUSTEXT;
export const MINST_AVGJORDA = 5;

export type Lofte = typeof loften.$inferSelect & { fragaSlug: string | null; rattelser: { datum: string; text: string }[] };
export type Loftesfilter = { status?: Loftesstatus; amne?: string; person?: string };

/** Väntande först, närmast i tid överst. Sedan avgjorda, senast avgjorda överst. */
export async function hamtaLoften(db: Db, visaUtkast: boolean): Promise<Lofte[]> {
  const rader = await db.select({ lofte: loften, fragaSlug: fragor.slug }).from(loften)
    .leftJoin(fragor, eq(fragor.id, loften.fragaId))
    .where(and(visaUtkast ? undefined : eq(loften.publicering, "publicerad")))
    .orderBy(sql`${loften.status} <> 'vantar'`, sql`${loften.avgjort} desc nulls first`, asc(loften.senast), asc(loften.id));
  const ratt = await db.select().from(rattelser).where(isNotNull(rattelser.lofteId)).orderBy(asc(rattelser.id));
  return rader.map((r) => ({
    ...r.lofte, fragaSlug: r.fragaSlug,
    rattelser: ratt.filter((x) => x.lofteId === r.lofte.id).map(({ datum, text }) => ({ datum, text })),
  }));
}

export function filtrera(lista: Lofte[], f: Loftesfilter): Lofte[] {
  return lista.filter((l) => (!f.status || l.status === f.status) && (!f.amne || l.amne === f.amne) && (!f.person || l.person === f.person));
}

export type Personfacit = { person: string; roll: string; infriade: number; delvis: number; avgjorda: number };

/**
 * Hur det gått för varje person, men först när minst fem löften är avgjorda.
 * "Går inte att avgöra" räknas inte åt något håll. Utkast räknas aldrig.
 */
export function personfacit(lista: Pick<Lofte, "person" | "roll" | "status" | "publicering">[]): Personfacit[] {
  const per = new Map<string, Personfacit>();
  for (const l of lista) {
    if (l.publicering !== "publicerad" || l.status === "vantar" || l.status === "gar_inte_att_avgora") continue;
    const p = per.get(l.person) ?? { person: l.person, roll: l.roll, infriade: 0, delvis: 0, avgjorda: 0 };
    p.avgjorda++;
    if (l.status === "infriat") p.infriade++;
    if (l.status === "delvis") p.delvis++;
    per.set(l.person, p);
  }
  return [...per.values()].filter((p) => p.avgjorda >= MINST_AVGJORDA).sort((a, b) => a.person.localeCompare(b.person, "sv"));
}
