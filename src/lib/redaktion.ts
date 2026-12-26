import { and, asc, count, desc, eq, gte, inArray, sql } from "drizzle-orm";
import type { Db } from "@/db/lokal";
import { facit, fragor, inlamningar, kuponger, loften, rattelser, redaktionslogg, svarsval, trorSvar, uppfoljningar, villRaknare } from "@/db/schema";
import type { Amne } from "./arkiv";
import { STATUSTEXT, type Loftesstatus } from "./loften";
import { VALORDNING, type Val } from "./rattning";
import { dagIDag, finnsVecka, svenskTid, veckotider } from "./tid";

/** Ett fel som ska visas för redaktören, till skillnad från ett fel i koden. */
export class Redaktionsfel extends Error {}

export const ANTAL_RADER = 13;
export const PARTIER = ["S", "SD", "M", "V", "C", "KD", "MP", "L"] as const;
export type Sida = "regering" | "opposition";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Kupong = typeof kuponger.$inferSelect;
type Fraga = typeof fragor.$inferSelect;
type Lofte = typeof loften.$inferSelect;

const logga = (tx: Tx, tid: Date, handelse: string, galler: string) => tx.insert(redaktionslogg).values({ tid, handelse, galler });

export function slugga(text: string): string {
  return text.toLocaleLowerCase("sv-SE").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 70).replace(/-+$/, "");
}

const dag = (d: string) => {
  const [ar, manad, dagen] = d.split("-").map(Number) as [number, number, number];
  return { ar, manad, dag: dagen };
};

/* ---------- Kuponger ---------- */

export async function skapaKupong(db: Db, ar: number, vecka: number, nu: Date): Promise<number> {
  if (!finnsVecka(ar, vecka)) throw new Redaktionsfel(`Vecka ${vecka} finns inte ${ar}.`);
  const tider = veckotider(ar, vecka);
  if (tider.laser <= nu) throw new Redaktionsfel("Den veckan har redan börjat.");
  return db.transaction(async (tx) => {
    const [k] = await tx.insert(kuponger).values({ ar, vecka, ...tider }).onConflictDoNothing().returning();
    if (!k) throw new Redaktionsfel(`Det finns redan en kupong för vecka ${vecka}.`);
    await tx.insert(fragor).values(Array.from({ length: ANTAL_RADER }, (_, i) => ({
      kupongId: k.id, nummer: i + 1, slug: `utkast-${k.id}-${i + 1}`, fraga: "", amne: "Politik" as const, facitregel: "", kalla: "", avgors: svenskTidDag(dagIDag(tider.klar)),
    })));
    await logga(tx, nu, "Ny kupong", `Vecka ${vecka} ${ar}`);
    return k.id;
  });
}

const svenskTidDag = (d: string) => { const x = dag(d); return svenskTid(x.ar, x.manad, x.dag, 18); };

async function lasKupong(tx: Tx, id: number): Promise<Kupong> {
  const [k] = await tx.select().from(kuponger).where(eq(kuponger.id, id)).for("update");
  if (!k) throw new Redaktionsfel("Kupongen finns inte.");
  return k;
}

export async function taBortKupong(db: Db, id: number, nu: Date): Promise<void> {
  await db.transaction(async (tx) => {
    const k = await lasKupong(tx, id);
    if (k.status === "publicerad") throw new Redaktionsfel("En publicerad kupong går inte att ta bort.");
    const [n] = await tx.select({ n: count() }).from(inlamningar).where(eq(inlamningar.kupongId, id));
    if (n!.n > 0) throw new Redaktionsfel("Någon har redan lämnat in den här kupongen.");
    const ids = (await tx.select({ id: fragor.id }).from(fragor).where(eq(fragor.kupongId, id))).map((f) => f.id);
    const [kopplat] = await tx.select({ id: loften.id }).from(loften).where(inArray(loften.fragaId, ids)).limit(1);
    if (kopplat) throw new Redaktionsfel("Ett löfte hör ihop med en fråga i kupongen. Ta bort kopplingen först.");
    await tx.delete(svarsval).where(inArray(svarsval.fragaId, ids));
    await tx.delete(fragor).where(eq(fragor.kupongId, id));
    await tx.delete(kuponger).where(eq(kuponger.id, id));
    await logga(tx, nu, "Utkast borttaget", `Vecka ${k.vecka} ${k.ar}`);
  });
}

export type Fragedata = {
  fraga: string; forklaring: string | null; amne: Amne; val: Partial<Record<Val, string>>;
  facitregel: string; kalla: string; kallaUrl: string | null; avgors: string;
  villFraga: string | null; villBlirAv: Val | null; parti: string | null; sida: Sida | null;
};

/** Sparar ett utkast. Det får vara ofärdigt; kraven gäller först vid publicering. */
export async function sparaFraga(db: Db, id: number, d: Fragedata): Promise<void> {
  if ((d.villFraga === null) !== (d.villBlirAv === null)) throw new Redaktionsfel("En vill-fråga behöver både en fråga och vilket svar som betyder att det blir av.");
  if (d.villBlirAv && !d.val[d.villBlirAv]) throw new Redaktionsfel(`Svar ${d.villBlirAv} är tomt, så det kan inte betyda att det blir av.`);
  await db.transaction(async (tx) => {
    const [f] = await tx.select().from(fragor).where(eq(fragor.id, id));
    if (!f) throw new Redaktionsfel("Frågan finns inte.");
    if ((await lasKupong(tx, f.kupongId)).status === "publicerad") throw new Redaktionsfel("Kupongen är publicerad, så frågan är låst.");
    for (const val of VALORDNING) {
      const text = d.val[val];
      if (text) {
        await tx.insert(svarsval).values({ fragaId: id, val, text }).onConflictDoUpdate({ target: [svarsval.fragaId, svarsval.val], set: { text } });
        continue;
      }
      const [svar] = await tx.select({ id: trorSvar.fragaId }).from(trorSvar).where(and(eq(trorSvar.fragaId, id), eq(trorSvar.val, val))).limit(1);
      const [vill] = await tx.select({ id: villRaknare.fragaId }).from(villRaknare).where(and(eq(villRaknare.fragaId, id), eq(villRaknare.tror, val))).limit(1);
      if (svar || vill) throw new Redaktionsfel(`Någon har redan svarat ${val}, så svaret går inte att ta bort.`);
      await tx.delete(svarsval).where(and(eq(svarsval.fragaId, id), eq(svarsval.val, val)));
    }
    await tx.update(fragor).set({
      fraga: d.fraga, forklaring: d.forklaring, amne: d.amne, facitregel: d.facitregel, kalla: d.kalla, kallaUrl: d.kallaUrl,
      avgors: svenskTidDag(d.avgors), villFraga: d.villFraga, villBlirAv: d.villBlirAv, parti: d.parti, sida: d.sida,
    }).where(eq(fragor.id, id));
  });
}

/** Vad som måste fyllas i innan frågan får publiceras. */
export function saknas(f: Pick<Fraga, "fraga" | "facitregel" | "kalla" | "avgors">, val: { val: Val }[], k: Pick<Kupong, "laser" | "klar">): string[] {
  const ut: string[] = [];
  if (!f.fraga) ut.push("fråga");
  if (!val.some((v) => v.val === "1") || !val.some((v) => v.val === "2")) ut.push("svar 1 och 2");
  if (!f.facitregel) ut.push("facitregel");
  if (!f.kalla) ut.push("källa");
  if (dagIDag(f.avgors) < dagIDag(k.laser) || dagIDag(f.avgors) > dagIDag(k.klar)) ut.push("ett datum inom veckan");
  return ut;
}

export type Redaktionsrad = Fraga & { val: { val: Val; text: string }[]; saknas: string[]; facit: typeof facit.$inferSelect | null };
export type Redaktionskupong = Kupong & { rader: Redaktionsrad[]; antalFacit: number };

export async function hamtaRedaktionskupong(db: Db | Tx, id: number): Promise<Redaktionskupong | null> {
  const [k] = await db.select().from(kuponger).where(eq(kuponger.id, id));
  if (!k) return null;
  const fr = await db.select().from(fragor).where(eq(fragor.kupongId, id)).orderBy(asc(fragor.nummer));
  const ids = fr.map((f) => f.id);
  const val = await db.select().from(svarsval).where(inArray(svarsval.fragaId, ids));
  const fa = await db.select().from(facit).where(inArray(facit.fragaId, ids));
  const rader = fr.map((f) => {
    const v = VALORDNING.flatMap((x) => val.filter((y) => y.fragaId === f.id && y.val === x).map(({ text }) => ({ val: x, text })));
    return { ...f, val: v, saknas: saknas(f, v, k), facit: fa.find((x) => x.fragaId === f.id) ?? null };
  });
  return { ...k, rader, antalFacit: fa.length };
}

/** Allt kontrolleras igen här, oavsett vad sidan visade. Kupongen öppnar sedan av sig själv på torsdagen. */
export async function publiceraKupong(db: Db, id: number, nu: Date): Promise<void> {
  await db.transaction(async (tx) => {
    const las = await lasKupong(tx, id);
    if (las.status === "publicerad") throw new Redaktionsfel("Kupongen är redan publicerad.");
    if (nu >= las.laser) throw new Redaktionsfel("Veckan har redan låsts, så kupongen går inte att publicera.");
    const k = (await hamtaRedaktionskupong(tx, id))!;
    const brister = k.rader.filter((r) => r.saknas.length > 0);
    if (k.rader.length !== ANTAL_RADER) throw new Redaktionsfel(`Kupongen ska ha ${ANTAL_RADER} rader.`);
    if (brister.length > 0) throw new Redaktionsfel(brister.map((r) => `Rad ${r.nummer} saknar ${r.saknas.join(", ")}.`).join(" "));
    for (const r of k.rader) {
      if (!r.slug.startsWith("utkast-")) continue;
      const bas = `${slugga(r.fraga) || "fraga"}-${k.ar}-v${k.vecka}`;
      const [upptagen] = await tx.select({ id: fragor.id }).from(fragor).where(eq(fragor.slug, bas));
      await tx.update(fragor).set({ slug: upptagen ? `${bas}-${r.nummer}` : bas }).where(eq(fragor.id, r.id));
    }
    await tx.update(kuponger).set({ status: "publicerad" }).where(eq(kuponger.id, id));
    await logga(tx, nu, "Kupong publicerad", `Vecka ${k.vecka} ${k.ar}`);
  });
}

/* ---------- Facit ---------- */

export type Facitdata = { ratt: Val | null; vadHande: string | null; kallaUrl: string | null; skal: string | null };

/** ratt = null betyder struken. Ett ändrat utfall blir en öppen rättelse och kräver ett skäl. */
export async function sattFacit(db: Db, fragaId: number, d: Facitdata, nu: Date, tillatUtkast = false): Promise<"nytt" | "rattat" | "text"> {
  return db.transaction(async (tx) => {
    const [f] = await tx.select().from(fragor).where(eq(fragor.id, fragaId));
    if (!f) throw new Redaktionsfel("Frågan finns inte.");
    const k = await lasKupong(tx, f.kupongId);
    if (k.status !== "publicerad" && !tillatUtkast) throw new Redaktionsfel("Kupongen är inte publicerad.");
    if (nu < k.laser) throw new Redaktionsfel("Facit går att sätta först när kupongen har låsts.");
    const val = await tx.select().from(svarsval).where(eq(svarsval.fragaId, fragaId));
    if (d.ratt && !val.some((v) => v.val === d.ratt)) throw new Redaktionsfel("Det svaret finns inte på raden.");
    const namn = (r: Val | null) => (r ? val.find((v) => v.val === r)!.text : "struken");
    const galler = `Vecka ${k.vecka} ${k.ar}, rad ${f.nummer}`;
    const varden = { ratt: d.ratt, struken: d.ratt === null, vadHande: d.vadHande, kallaUrl: d.kallaUrl };

    const [gammalt] = await tx.select().from(facit).where(eq(facit.fragaId, fragaId));
    if (!gammalt) {
      await tx.insert(facit).values({ fragaId, ...varden });
      await logga(tx, nu, `Facit: ${namn(d.ratt)}`, galler);
      return "nytt";
    }
    if (gammalt.ratt !== d.ratt) {
      if (!d.skal) throw new Redaktionsfel("Skriv varför facit ändras. Rättelsen syns öppet på sajten.");
      await tx.insert(rattelser).values({ fragaId, datum: dagIDag(nu), text: `Facit ändrades från ”${namn(gammalt.ratt)}” till ”${namn(d.ratt)}”. ${d.skal}` });
      await logga(tx, nu, `Rättelse: ${namn(gammalt.ratt)} blev ${namn(d.ratt)}`, galler);
    } else {
      await logga(tx, nu, "Text om vad som hände ändrad", galler);
    }
    await tx.update(facit).set(varden).where(eq(facit.fragaId, fragaId));
    return gammalt.ratt !== d.ratt ? "rattat" : "text";
  });
}

export async function laggTillUppfoljning(db: Db, fragaId: number, d: { datum: string; text: string; kallaUrl: string | null }, nu: Date): Promise<void> {
  if (!d.text) throw new Redaktionsfel("Skriv vad som har hänt.");
  await db.transaction(async (tx) => {
    const [f] = await tx.select({ nummer: fragor.nummer, ar: kuponger.ar, vecka: kuponger.vecka, facit: facit.fragaId }).from(fragor)
      .innerJoin(kuponger, eq(kuponger.id, fragor.kupongId)).leftJoin(facit, eq(facit.fragaId, fragor.id)).where(eq(fragor.id, fragaId));
    if (!f?.facit) throw new Redaktionsfel("Sätt facit innan du lägger till en uppföljning.");
    await tx.insert(uppfoljningar).values({ fragaId, ...d });
    await logga(tx, nu, "Uppföljning tillagd", `Vecka ${f.vecka} ${f.ar}, rad ${f.nummer}`);
  });
}

export async function taBortUppfoljning(db: Db, id: number, nu: Date): Promise<void> {
  await db.transaction(async (tx) => {
    const [u] = await tx.delete(uppfoljningar).where(eq(uppfoljningar.id, id)).returning();
    if (u) await logga(tx, nu, "Uppföljning borttagen", u.text.slice(0, 120));
  });
}

/* ---------- Löften ---------- */

export type Loftesdata = Pick<Lofte, "person" | "roll" | "parti" | "sida" | "amne" | "lofte" | "arCitat" | "datum" | "kalla" | "kallaUrl" | "kriterium" | "senast" | "fragaId" | "anteckning">;

export async function sparaLofte(db: Db, id: number | null, d: Loftesdata): Promise<number> {
  if (!d.person || !d.lofte) throw new Redaktionsfel("Fyll i minst person och löfte.");
  return db.transaction(async (tx) => {
    if (id === null) {
      const bas = slugga(`${d.person} ${d.lofte}`).slice(0, 60);
      const [l] = await tx.insert(loften).values({ ...d, slug: `${bas}-${crypto.randomUUID().slice(0, 6)}` }).returning();
      return l!.id;
    }
    const [l] = await tx.select().from(loften).where(eq(loften.id, id)).for("update");
    if (!l) throw new Redaktionsfel("Löftet finns inte.");
    if (l.publicering === "publicerad") throw new Redaktionsfel("Löftet är publicerat och därför låst.");
    await tx.update(loften).set(d).where(eq(loften.id, id));
    return id;
  });
}

export function loftetSaknar(l: Pick<Lofte, "person" | "roll" | "lofte" | "kalla" | "kallaUrl" | "kriterium" | "datum" | "senast">): string[] {
  const ut: string[] = [];
  if (!l.person) ut.push("person");
  if (!l.roll) ut.push("roll");
  if (!l.lofte) ut.push("löfte");
  if (!l.kalla) ut.push("källa");
  if (!l.kallaUrl) ut.push("länk till källan");
  if (!l.kriterium) ut.push("vad som räknas som infriat");
  if (l.senast < l.datum) ut.push("ett slutdatum efter löftet");
  return ut;
}

export async function publiceraLofte(db: Db, id: number, nu: Date): Promise<void> {
  await db.transaction(async (tx) => {
    const [l] = await tx.select().from(loften).where(eq(loften.id, id)).for("update");
    if (!l) throw new Redaktionsfel("Löftet finns inte.");
    if (l.publicering === "publicerad") throw new Redaktionsfel("Löftet är redan publicerat.");
    const brister = loftetSaknar(l);
    if (brister.length > 0) throw new Redaktionsfel(`Löftet saknar ${brister.join(", ")}.`);
    await tx.update(loften).set({ publicering: "publicerad", publicerad: dagIDag(nu) }).where(eq(loften.id, id));
    await logga(tx, nu, "Löfte publicerat", `${l.person}: ${l.lofte}`);
  });
}

export async function taBortLofte(db: Db, id: number, nu: Date): Promise<void> {
  await db.transaction(async (tx) => {
    const [l] = await tx.select().from(loften).where(eq(loften.id, id)).for("update");
    if (!l) return;
    if (l.publicering === "publicerad") throw new Redaktionsfel("Ett publicerat löfte går inte att ta bort.");
    await tx.delete(loften).where(eq(loften.id, id));
    await logga(tx, nu, "Löftesutkast borttaget", `${l.person}: ${l.lofte}`);
  });
}

export type Loftesfacit = { status: Loftesstatus; motivering: string | null; avgjortKallaUrl: string | null; svar: string | null; skal: string | null };

/** Status och den omnämndas svar. Ett redan avgjort löfte som ändras blir en öppen rättelse. */
export async function avgorLofte(db: Db, id: number, d: Loftesfacit, nu: Date): Promise<void> {
  const { skal, ...falt } = d;
  await db.transaction(async (tx) => {
    const [l] = await tx.select().from(loften).where(eq(loften.id, id)).for("update");
    if (!l) throw new Redaktionsfel("Löftet finns inte.");
    if (l.publicering !== "publicerad") throw new Redaktionsfel("Publicera löftet innan du avgör det.");
    if (d.status !== "vantar" && !d.motivering) throw new Redaktionsfel("Skriv en kort motivering.");
    const galler = `${l.person}: ${l.lofte}`;
    const idag = dagIDag(nu);
    if (l.status !== d.status) {
      if (l.status !== "vantar") {
        if (!skal) throw new Redaktionsfel("Skriv varför bedömningen ändras. Rättelsen syns öppet på sajten.");
        await tx.insert(rattelser).values({ lofteId: id, datum: idag, text: `Bedömningen ändrades från ”${STATUSTEXT[l.status]}” till ”${STATUSTEXT[d.status]}”. ${skal}` });
      }
      await logga(tx, nu, `${l.status === "vantar" ? "Löfte avgjort" : "Rättelse av löfte"}: ${STATUSTEXT[d.status]}`, galler);
    }
    if ((l.svar ?? "") !== (d.svar ?? "")) await logga(tx, nu, "Svar från den omnämnda ändrat", galler);
    if (l.status === d.status && l.motivering !== d.motivering) await logga(tx, nu, "Motivering ändrad", galler);
    const avgjort = d.status === "vantar" ? null : l.status === d.status ? l.avgjort : idag;
    await tx.update(loften).set({ ...falt, avgjort }).where(eq(loften.id, id));
  });
}

/* ---------- Balans och logg ---------- */

const ATTA_VECKOR = 56 * 86_400_000;
export type Balansrad = { namn: string; fragor: number; loften: number; summa: number };
export type Balans = { partier: Balansrad[]; sidor: Balansrad[]; varningar: string[] };
type Post = { parti: string | null; sida: Sida | null };

export function raknaBalans(fr: Post[], lo: Post[]): Balans {
  const rad = (namn: string, ar: (p: Post) => boolean): Balansrad => {
    const f = fr.filter(ar).length;
    const l = lo.filter(ar).length;
    return { namn, fragor: f, loften: l, summa: f + l };
  };
  const partier = PARTIER.map((p) => rad(p, (x) => x.parti === p));
  const sidor = [rad("Regeringen", (x) => x.sida === "regering"), rad("Oppositionen", (x) => x.sida === "opposition")];
  const varningar: string[] = [];
  const [stor, liten] = [...sidor].sort((a, b) => b.summa - a.summa) as [Balansrad, Balansrad];
  if (stor.summa + liten.summa >= 6 && stor.summa > 2 * liten.summa) {
    varningar.push(`${stor.namn} har ${stor.summa} frågor och löften, ${liten.namn.toLocaleLowerCase("sv-SE")} har ${liten.summa}.`);
  }
  const alla = partier.reduce((s, p) => s + p.summa, 0);
  for (const p of partier) if (alla >= 6 && p.summa * 2 > alla) varningar.push(`${p.namn} står för ${p.summa} av ${alla} poster med parti.`);
  return { partier, sidor, varningar };
}

/** Senaste åtta veckorna och det som ligger som utkast, så att slagsida syns innan något publiceras. */
export async function hamtaBalans(db: Db, nu: Date): Promise<Balans> {
  const fran = new Date(nu.getTime() - ATTA_VECKOR);
  const fr = await db.select({ parti: fragor.parti, sida: fragor.sida }).from(fragor)
    .innerJoin(kuponger, eq(kuponger.id, fragor.kupongId)).where(gte(kuponger.laser, fran));
  const lo = await db.select({ parti: loften.parti, sida: loften.sida }).from(loften)
    .where(sql`${loften.publicering} = 'utkast' or coalesce(${loften.publicerad}, ${loften.datum}) >= ${dagIDag(fran)}`);
  return raknaBalans(fr, lo);
}

export const hamtaLogg = (db: Db, antal = 200) => db.select().from(redaktionslogg).orderBy(desc(redaktionslogg.id)).limit(antal);
