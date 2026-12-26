import { and, eq, inArray, sql } from "drizzle-orm";
import type { Db } from "@/db/lokal";
import { deltagare, fragor, inlamningar, kuponger, svarsval, trorSvar, villRaknare } from "@/db/schema";
import { VALORDNING, type Val } from "./rattning";
import { arOppen } from "./tid";
import { VILLVAL, type Vill } from "./vill";

export type Inlamning = { kupongId: number; svar: Record<string, Val>; vill: Record<string, Vill> };
export type Inlamningssvar = "ok" | "redan" | "stangd" | "ogiltig";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const arDeltagarId = (s: unknown): s is string => typeof s === "string" && UUID.test(s);

/** Läser okänd indata. Returnerar null om formen är fel. */
export function tolkaInlamning(data: unknown): Inlamning | null {
  if (typeof data !== "object" || data === null) return null;
  const { kupongId, svar, vill } = data as Record<string, unknown>;
  const arKarta = (k: unknown, tillatna: readonly string[]) =>
    typeof k === "object" && k !== null && !Array.isArray(k) &&
    Object.entries(k).every(([id, v]) => /^[1-9]\d{0,8}$/.test(id) && typeof v === "string" && tillatna.includes(v));
  if (!Number.isInteger(kupongId) || (kupongId as number) < 1 || (kupongId as number) > 2_147_483_647) return null;
  if (!arKarta(svar, VALORDNING) || !arKarta(vill, VILLVAL)) return null;
  return data as Inlamning;
}

/**
 * Lämnar in en kupong. Allt sker i en transaktion: antingen räknas allt eller inget.
 *
 * Vill-svaren blir bara +1 i en räknare. Varje inlämning skriver om *alla* kupongens
 * räknare, även de som inte ändras och även när ingen vill-fråga besvarats. Annars
 * skulle Postgres interna transaktionsnummer (xmin) avslöja vad den senaste ville.
 */
export async function lamnaIn(
  db: Db, deltagareId: string, inl: Inlamning, nu: Date, tillatUtkast = false,
): Promise<Inlamningssvar> {
  return db.transaction(async (tx) => {
    const [kupong] = await tx.select().from(kuponger).where(eq(kuponger.id, inl.kupongId)).for("no key update");
    if (!kupong || (kupong.status !== "publicerad" && !tillatUtkast)) return "ogiltig";

    const [finns] = await tx.select().from(inlamningar)
      .where(and(eq(inlamningar.deltagareId, deltagareId), eq(inlamningar.kupongId, kupong.id)));
    if (finns) return "redan";
    if (!arOppen(kupong, nu)) return "stangd";

    const rader = await tx.select({ id: fragor.id, villFraga: fragor.villFraga }).from(fragor).where(eq(fragor.kupongId, kupong.id));
    const ids = rader.map((r) => r.id);
    if (ids.length === 0) return "ogiltig";
    const val = await tx.select({ fragaId: svarsval.fragaId, val: svarsval.val }).from(svarsval).where(inArray(svarsval.fragaId, ids));
    const giltiga = new Set(val.map((v) => `${v.fragaId}:${v.val}`));
    const villIds = rader.filter((r) => r.villFraga).map((r) => r.id);

    const allaRaderGiltiga = Object.keys(inl.svar).length === ids.length && ids.every((id) => giltiga.has(`${id}:${inl.svar[id]}`));
    const allaVillGiltiga = Object.keys(inl.vill).every((id) => villIds.includes(Number(id)));
    if (!allaRaderGiltiga || !allaVillGiltiga) return "ogiltig";

    await tx.insert(deltagare).values({ id: deltagareId }).onConflictDoNothing();
    await tx.insert(inlamningar).values({ deltagareId, kupongId: kupong.id });
    await tx.insert(trorSvar).values(ids.map((fragaId) => ({ deltagareId, fragaId, val: inl.svar[fragaId]! })));

    if (villIds.length > 0) {
      const nollor = val.filter((v) => villIds.includes(v.fragaId))
        .flatMap((v) => VILLVAL.map((vill) => ({ fragaId: v.fragaId, vill, tror: v.val })));
      await tx.insert(villRaknare).values(nollor).onConflictDoNothing();
      const traff = villIds.filter((id) => inl.vill[id]).map((id) =>
        sql`(${villRaknare.fragaId} = ${id} and ${villRaknare.vill} = ${inl.vill[id]!} and ${villRaknare.tror} = ${inl.svar[id]!})`);
      const okning = traff.length ? sql`case when ${sql.join(traff, sql` or `)} then 1 else 0 end` : sql`0`;
      await tx.update(villRaknare).set({ antal: sql`${villRaknare.antal} + ${okning}` }).where(inArray(villRaknare.fragaId, villIds));
    }
    return "ok";
  });
}

/** Tar bort deltagaren, tror-svaren och inlämningarna. Vill-räknarna går inte att koppla och ligger kvar. */
export async function raderaDeltagare(db: Db, id: string): Promise<void> {
  await db.delete(deltagare).where(eq(deltagare.id, id));
}
