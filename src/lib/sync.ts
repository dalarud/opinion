import { Prisma } from "@prisma/client";
import { SOURCES } from "@/sources";
import { fetchMonth, recentMonths } from "@/sources/spot";
import type { SourceContext } from "@/sources/types";
import { db } from "./db";
import { today } from "./format";
import { providerKey } from "./provider";
import { notify } from "./notify";

const date = (s?: string | null) => (s ? new Date(s + "T00:00:00Z") : null);
let running: Promise<void> | null = null;

/** Hämtar alla källor. Ett fel i en källa stoppar inte de andra och raderar inget. */
export function runSync(): Promise<void> {
  running ??= doSync().finally(() => { running = null; });
  return running;
}
export const syncRunning = () => running !== null;

async function track(sourceId: string, work: () => Promise<{ count: number; message: string }>) {
  const run = await db.syncRun.create({ data: { sourceId } });
  try {
    const r = await work();
    await db.syncRun.update({ where: { id: run.id }, data: { ok: true, count: r.count, message: r.message, finishedAt: new Date() } });
  } catch (e) {
    await db.syncRun.update({ where: { id: run.id }, data: { ok: false, message: (e as Error).message.slice(0, 500), finishedAt: new Date() } });
  }
}

async function doSync() {
  const h = await db.household.findFirst();
  if (!h) return;
  await Promise.all([track("spotpris", () => syncSpot(h.zone)), syncOffers(h.zone, h.annualKwh)]);
  await fillUnknown();
  await notify().catch((e) => console.error("Avisering misslyckades:", (e as Error).message));
}

/** Vet man inte sitt påslag används bolagets eget pris från Elpriskollen, tydligt märkt. */
export async function fillUnknown() {
  const contracts = await db.contract.findMany({ where: { category: "el", energyMilli: null, energyType: "spot" } });
  if (!contracts.length) return;
  const offers = await db.offer.findMany({ where: { category: "el", active: true, energyType: "spot", bindingMonths: 0 }, orderBy: { energyMilli: "asc" } });
  for (const c of contracts) {
    const same = offers.filter((o) => providerKey(o.provider) === providerKey(c.provider));
    const pick = same[Math.floor(same.length / 2)];
    if (pick)
      await db.contract.update({ where: { id: c.id }, data: {
        energyMilli: pick.energyMilli, feeOre: c.feeOre || pick.feeOre,
        sourceText: `Uppskattat från ${pick.provider}: ${pick.name}. Kontrollera mot din faktura`, sourceUrl: pick.url,
      } });
  }
}

async function syncSpot(zone: string) {
  const have = new Set((await db.spotMonth.findMany({ where: { zone }, select: { month: true } })).map((m) => m.month));
  const wanted = recentMonths(today(), 24).filter((m) => !have.has(m));
  for (const month of wanted) {
    const r = await fetchMonth(zone, month);
    const data = { ...r, fetchedAt: new Date() };
    await db.spotMonth.upsert({ where: { zone_month: { zone, month } }, create: { zone, month, ...data }, update: data });
  }
  return { count: wanted.length, message: wanted.length ? `${wanted.length} nya månader hämtades.` : "Alla 24 månader finns redan." };
}

async function syncOffers(zone: string, annualKwh: number) {
  for (const source of SOURCES)
    await track(source.id, async () => {
      const known = await db.offer.findMany({ where: { active: true }, select: { provider: true, category: true }, distinct: ["provider", "category"] });
      const providers = known.map((k) => ({ name: k.provider, category: k.category as "el" | "mobil" }));
      const ctx: SourceContext = { zone, annualKwh, today: today(), providers };
      const { offers, cashback, notes } = await source.fetch(ctx);
      const before = (await db.offer.count({ where: { sourceId: source.id, active: true, ...(offers.some((o) => o.zones?.length) ? { zones: { has: zone } } : {}) } }))
        + (await db.cashbackOffer.count({ where: { sourceId: source.id, active: true } }));
      const count = offers.length + cashback.length;
      // Skyddar mot att en ändrad sida tömmer underlaget.
      if (count === 0) throw new Error("Källan gav inga uppgifter. Sidan kan ha ändrats. Tidigare uppgifter ligger kvar.");
      if (before >= 6 && count < before * 0.4) throw new Error(`Bara ${count} av tidigare ${before} uppgifter hittades. Tidigare uppgifter ligger kvar.`);

      const fetchedAt = new Date();
      const ids: string[] = [];
      const ops: Prisma.PrismaPromise<unknown>[] = [];
      for (const { externalId, ...o } of offers) {
        const id = `${source.id}:${zone && o.zones?.length ? zone + ":" : ""}${externalId}`;
        ids.push(id);
        const data = { ...o, campaignUntil: date(o.campaignUntil), zones: o.zones ?? [], sourceId: source.id, fetchedAt, active: true };
        ops.push(db.offer.upsert({ where: { id }, create: { id, ...data }, update: data }));
      }
      for (const { externalId, ...c } of cashback) {
        const id = `${source.id}:${externalId}`;
        ids.push(id);
        const data = { ...c, sourceId: source.id, fetchedAt, active: true };
        ops.push(db.cashbackOffer.upsert({ where: { id }, create: { id, ...data }, update: data }));
      }
      ops.push(db.offer.updateMany({ where: { sourceId: source.id, id: { notIn: ids } }, data: { active: false } }));
      ops.push(db.cashbackOffer.updateMany({ where: { sourceId: source.id, id: { notIn: ids } }, data: { active: false } }));
      await db.$transaction(ops);
      return { count, message: notes.join(" ") };
    });
}

/** Startas en gång per server. Kontrollerar varje timme om det är dags. */
export function startSchedule() {
  const tick = async () => {
    try {
      const hours = (d?: Date) => (d ? (Date.now() - d.getTime()) / 3_600_000 : Infinity);
      const runs = await db.syncRun.findMany({ orderBy: { startedAt: "desc" }, take: 100 });
      const old = SOURCES.some((x) => hours(runs.find((r) => r.sourceId === x.id && r.ok)?.startedAt) > 20);
      // Misslyckas en källa försöker vi igen efter fyra timmar, inte oftare.
      if (old && hours(runs[0]?.startedAt) > 4) await runSync();
    } catch (e) {
      console.error("Schemalagd hämtning misslyckades:", (e as Error).message);
    }
  };
  setTimeout(tick, 5_000);
  setInterval(tick, 3_600_000);
}
