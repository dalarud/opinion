import { and, asc, count, desc, eq, inArray, lte } from "drizzle-orm";
import type { Db } from "@/db/lokal";
import { facit, fragor, inlamningar, kuponger, rattelser, svarsval, trorSvar, villRaknare } from "@/db/schema";
import { folketsVal, modigtRatt, procent, raknaPoang, VALORDNING, type Antal, type Poang, type Utfall, type Val } from "./rattning";
import { datum, veckospann } from "./tid";
import { villresultat, type Villresultat } from "./vill";

export type Rad = {
  id: number;
  slug: string;
  nummer: number;
  amne: string;
  fraga: string;
  forklaring: string | null;
  facitregel: string;
  kalla: string;
  kallaUrl: string | null;
  avgors: string;
  val: { val: Val; text: string }[];
  villFraga: string | null;
};

export type Radresultat = {
  mitt: Val | null;
  /** Null tills man har lämnat in eller kupongen är låst. */
  folket: { andel: Partial<Record<Val, number>>; val: Val | null } | null;
  facit: Utfall | null;
  vadHande: string | null;
  facitUrl: string | null;
  modigt: boolean;
  /** Datum för senaste ändringen av facit, om det har rättats. */
  rattades: string | null;
  vill: (Villresultat & { trorBlirAv: number }) | null;
};

export type Kupongvy = {
  id: number;
  ar: number;
  vecka: number;
  spann: string;
  oppen: boolean;
  utkast: boolean;
  testdata: boolean;
  inlamnad: boolean;
  /** Alla rader har fått facit. */
  rattad: boolean;
  rader: Rad[];
  resultat: Record<number, Radresultat>;
  deltagare: number | null;
  poang: Poang | null;
  folketsPoang: Poang | null;
};

type Kupongrad = typeof kuponger.$inferSelect;

/** "2027-1" → [2027, 1] */
export function tolkaNyckel(nyckel: string): [number, number] | undefined {
  const m = /^(\d{4})-(\d{1,2})$/.exec(nyckel);
  return m ? [Number(m[1]), Number(m[2])] : undefined;
}

/** Kuponger som har öppnat, nyast först. */
export async function synligaKuponger(db: Db, nu: Date, visaUtkast: boolean): Promise<Kupongrad[]> {
  return db.select().from(kuponger)
    .where(and(lte(kuponger.oppnar, nu), visaUtkast ? undefined : eq(kuponger.status, "publicerad")))
    .orderBy(desc(kuponger.oppnar));
}

export async function harLamnatIn(db: Db, kupongId: number, deltagareId: string): Promise<boolean> {
  const rad = await db.select({ id: inlamningar.kupongId }).from(inlamningar)
    .where(and(eq(inlamningar.kupongId, kupongId), eq(inlamningar.deltagareId, deltagareId)));
  return rad.length > 0;
}

export async function byggKupongvy(db: Db, kupong: Kupongrad, deltagareId: string | null, nu: Date): Promise<Kupongvy> {
  const fr = await db.select().from(fragor).where(eq(fragor.kupongId, kupong.id)).orderBy(asc(fragor.nummer));
  const ids = fr.map((f) => f.id);
  const val = await db.select().from(svarsval).where(inArray(svarsval.fragaId, ids));
  const inlamnad = deltagareId !== null && (await harLamnatIn(db, kupong.id, deltagareId));

  // Folkets svar lämnar aldrig servern innan man har lämnat in eller kupongen är låst.
  const visaFolket = inlamnad || nu >= kupong.laser;
  const mina = new Map<number, Val>();
  const antal = new Map<number, Antal>();
  const utfall = new Map<number, Utfall>();
  const vadHande = new Map<number, string | null>();
  const facitUrl = new Map<number, string | null>();
  const rattades = new Map<number, string>();
  let raknare: (typeof villRaknare.$inferSelect)[] = [];
  let deltagarantal: number | null = null;

  if (inlamnad) {
    for (const s of await db.select().from(trorSvar).where(and(eq(trorSvar.deltagareId, deltagareId), inArray(trorSvar.fragaId, ids)))) {
      mina.set(s.fragaId, s.val);
    }
  }
  if (visaFolket) {
    const grupper = await db.select({ fragaId: trorSvar.fragaId, val: trorSvar.val, n: count() })
      .from(trorSvar).where(inArray(trorSvar.fragaId, ids)).groupBy(trorSvar.fragaId, trorSvar.val);
    for (const g of grupper) antal.set(g.fragaId, { ...antal.get(g.fragaId), [g.val]: g.n });
    raknare = await db.select().from(villRaknare).where(inArray(villRaknare.fragaId, ids));
    const [n] = await db.select({ n: count() }).from(inlamningar).where(eq(inlamningar.kupongId, kupong.id));
    deltagarantal = n?.n ?? 0;
    for (const r of await db.select().from(rattelser).where(inArray(rattelser.fragaId, ids)).orderBy(asc(rattelser.id))) rattades.set(r.fragaId!, r.datum);
    for (const f of await db.select().from(facit).where(inArray(facit.fragaId, ids))) {
      utfall.set(f.fragaId, f.struken || !f.ratt ? { struken: true } : { struken: false, ratt: f.ratt });
      vadHande.set(f.fragaId, f.vadHande);
      facitUrl.set(f.fragaId, f.kallaUrl);
    }
  }

  const rader: Rad[] = fr.map((f) => ({
    id: f.id, slug: f.slug, nummer: f.nummer, amne: f.amne, fraga: f.fraga, forklaring: f.forklaring, facitregel: f.facitregel,
    kalla: f.kalla, kallaUrl: f.kallaUrl, avgors: datum(f.avgors), villFraga: f.villFraga,
    val: VALORDNING.flatMap((v) => val.filter((x) => x.fragaId === f.id && x.val === v).map(({ val: vv, text }) => ({ val: vv, text }))),
  }));

  const folketsSvar = new Map<number, Val>();
  const resultat: Record<number, Radresultat> = {};
  fr.forEach((f, i) => {
    const a = antal.get(f.id) ?? {};
    const alternativ = rader[i]!.val.map((v) => v.val);
    const pct = procent(alternativ.map((v) => a[v] ?? 0));
    const andel: Partial<Record<Val, number>> = {};
    alternativ.forEach((v, j) => (andel[v] = pct[j]!));
    const fv = folketsVal(a);
    if (fv) folketsSvar.set(f.id, fv);
    const mitt = mina.get(f.id);
    resultat[f.id] = {
      mitt: mitt ?? null,
      folket: visaFolket ? { andel, val: fv } : null,
      facit: utfall.get(f.id) ?? null,
      vadHande: vadHande.get(f.id) ?? null,
      facitUrl: facitUrl.get(f.id) ?? null,
      rattades: rattades.get(f.id) ?? null,
      modigt: modigtRatt(mitt, utfall.get(f.id), a),
      vill: visaFolket && f.villBlirAv
        ? { ...villresultat(raknare.filter((r) => r.fragaId === f.id), f.villBlirAv), trorBlirAv: andel[f.villBlirAv] ?? 0 }
        : null,
    };
  });

  const rattad = ids.length > 0 && utfall.size === ids.length;
  return {
    id: kupong.id, ar: kupong.ar, vecka: kupong.vecka, spann: veckospann(kupong.ar, kupong.vecka),
    oppen: nu >= kupong.oppnar && nu < kupong.laser,
    utkast: kupong.status === "utkast", testdata: kupong.testdata, inlamnad, rattad, rader, resultat,
    deltagare: deltagarantal,
    poang: rattad && inlamnad ? raknaPoang(mina, utfall) : null,
    folketsPoang: rattad && folketsSvar.size > 0 ? raknaPoang(folketsSvar, utfall) : null,
  };
}
