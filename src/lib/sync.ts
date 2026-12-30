import { Prisma } from "@prisma/client";
import { SOURCES } from "@/sources";
import { fetchMonth, recentMonths } from "@/sources/spot";
import type { OfferSource, SourceContext } from "@/sources/types";
import { db } from "./db";
import { today } from "./format";
import { providerKey } from "./provider";
import { notify } from "./notify";

const date = (s?: string | null) => (s ? new Date(s + "T00:00:00Z") : null);
let running: Promise<void> | null = null;
type Options = { /** Hämta även det som redan är färskt. */ all?: boolean; /** Starta inget nytt efter så här många ms. */ budgetMs?: number };

/** Hämtar källorna. Ett fel i en källa stoppar inte de andra och raderar inget. */
export function runSync(options: Options = { all: true }): Promise<void> {
  running ??= doSync(options).finally(() => { running = null; });
  return running;
}
/** Läses ur databasen, eftersom hämtningen kan köras i en annan process. */
export const syncRunning = async () =>
  (await db.syncRun.count({ where: { finishedAt: null, startedAt: { gt: new Date(Date.now() - 90_000) } } })) > 0;

async function track(sourceId: string, work: () => Promise<{ count: number; message: string }>) {
  const run = await db.syncRun.create({ data: { sourceId } });
  try {
    const r = await work();
    await db.syncRun.update({ where: { id: run.id }, data: { ok: true, count: r.count, message: r.message, finishedAt: new Date() } });
  } catch (e) {
    await db.syncRun.update({ where: { id: run.id }, data: { ok: false, message: (e as Error).message.slice(0, 500), finishedAt: new Date() } });
  }
}

const HOUR = 3_600_000;
/** Vad som är äldre än 20 timmar. Misslyckas en källa försöker vi igen efter fyra timmar, inte oftare. */
export async function dueSources(): Promise<string[]> {
  const last = async (sourceId: string, ok?: true) => (await db.syncRun.findFirst({ where: { sourceId, ok }, orderBy: { startedAt: "desc" } }))?.startedAt.getTime() ?? 0;
  const ids = ["spotpris", ...SOURCES.map((s) => s.id)];
  const old = await Promise.all(ids.map(async (id) => Date.now() - (await last(id, true)) > 20 * HOUR && Date.now() - (await last(id)) > 4 * HOUR));
  return ids.filter((_, i) => old[i]);
}

async function doSync({ all, budgetMs = Infinity }: Options) {
  const start = Date.now();
  const h = await db.household.findFirst();
  if (!h) return;
  const due = all ? ["spotpris", ...SOURCES.map((s) => s.id)] : await dueSources();
  if (!due.length) return;
  const offers = SOURCES.filter((s) => s.id !== "refunder" && due.includes(s.id));
  // Olika sajter kan läsas samtidigt. Refunder behöver veta vilka bolag de andra hittade.
  await Promise.all([
    ...(due.includes("spotpris") ? [track("spotpris", () => syncSpot(h.zone))] : []),
    ...offers.map((s) => syncSource(s, h.zone, h.annualKwh)),
  ]);
  const refunder = SOURCES.find((s) => s.id === "refunder");
  if (refunder && due.includes("refunder") && Date.now() - start < budgetMs) await syncSource(refunder, h.zone, h.annualKwh);
  await fillUnknown();
  await notify().catch((e) => console.error("Avisering misslyckades:", (e as Error).message));
  await db.syncRun.deleteMany({ where: { startedAt: { lt: new Date(Date.now() - 60 * 24 * HOUR) } } });
}

/** Det som inte står i avtalet hämtas från bolagets egna priser, och avtalet märks med det. */
export async function fillUnknown() {
  const el = await db.contract.findMany({ where: { category: "el", energyMilli: null, energyType: "spot" } });
  const offers = el.length ? await db.offer.findMany({ where: { category: "el", active: true, energyType: "spot", bindingMonths: 0 }, orderBy: { energyMilli: "asc" } }) : [];
  for (const c of el) {
    const same = offers.filter((o) => providerKey(o.provider) === providerKey(c.provider));
    const pick = same[Math.floor(same.length / 2)];
    if (!pick) continue;
    const rest = c.note.replace("Påslaget stod inte i avtalet.", "").trim();
    await db.contract.update({ where: { id: c.id }, data: {
      energyMilli: pick.energyMilli, feeOre: c.feeOre || pick.feeOre, note: `${rest} Påslaget är bolagets vanliga pris från Elpriskollen, inte från ditt avtal.`.trim(), sourceUrl: pick.url,
    } });
  }
  const mobile = await db.contract.findMany({ where: { category: "mobil", dataGb: null, note: { contains: "Surfmängden stod inte" } } });
  for (const c of mobile) {
    const same = (await db.offer.findMany({ where: { category: "mobil", active: true, feeOre: c.feeOre } })).filter((o) => providerKey(o.provider) === providerKey(c.provider));
    if (same.length === 1 && same[0].dataGb !== null)
      await db.contract.update({ where: { id: c.id }, data: { dataGb: same[0].dataGb, note: `Surfmängden är hämtad från ${c.provider}s prissida.`, sourceUrl: same[0].url } });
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

const syncSource = (source: OfferSource, zone: string, annualKwh: number) =>
    track(source.id, async () => {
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
/** För servrar som alltid är igång. På Netlify gör netlify/functions/sync.mts samma sak. */
export function startSchedule() {
  const tick = () => runSync({}).catch((e) => console.error("Schemalagd hämtning misslyckades:", (e as Error).message));
  setTimeout(tick, 5_000);
  setInterval(tick, HOUR);
}
