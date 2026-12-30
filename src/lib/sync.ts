import { after } from "next/server";
import { SOURCES } from "@/sources";
import { fetchMonth, recentMonths } from "@/sources/spot";
import type { OfferSource, SourceContext } from "@/sources/types";
import { db, strings } from "./db";
import { today } from "./format";
import { providerKey } from "./provider";
import { notify } from "./notify";

/** En fråga får ha högst hundra värden. */
const chunks = <T,>(list: T[], size = 50) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));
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
  const zone = (await db.household.findFirst({ select: { zone: true } }))?.zone;
  const run = await db.syncRun.findFirst({ where: { sourceId: "spotpris" }, orderBy: { startedAt: "desc" } });
  // Saknas månader fortsätter vi nästa timme.
  if (zone && !old[0] && run?.ok && (await missingSpot(zone)).length) old[0] = true;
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

const missingSpot = async (zone: string) => {
  const have = new Set((await db.spotMonth.findMany({ where: { zone }, select: { month: true } })).map((m) => m.month));
  return recentMonths(today(), 24).filter((m) => !have.has(m));
};
async function syncSpot(zone: string) {
  const missing = await missingSpot(zone);
  // Cloudflare tillåter ett visst antal hämtningar åt gången. Resten tas nästa timme.
  const wanted = missing.slice(-12);
  for (const month of wanted) {
    const r = await fetchMonth(zone, month);
    const data = { ...r, fetchedAt: new Date() };
    await db.spotMonth.upsert({ where: { zone_month: { zone, month } }, create: { zone, month, ...data }, update: data });
  }
  return { count: wanted.length, message: wanted.length ? `${wanted.length} nya månader hämtades.${missing.length > wanted.length ? " Äldre månader hämtas strax." : ""}` : "Alla 24 månader finns redan." };
}

const syncSource = (source: OfferSource, zone: string, annualKwh: number) =>
    track(source.id, async () => {
      const known = await db.offer.findMany({ where: { active: true }, select: { provider: true, category: true }, distinct: ["provider", "category"] });
      const providers = known.map((k) => ({ name: k.provider, category: k.category as "el" | "mobil" }));
      const ctx: SourceContext = { zone, annualKwh, today: today(), providers };
      const { offers, cashback, notes } = await source.fetch(ctx);
      const oldOffers = (await db.offer.findMany({ where: { sourceId: source.id } }));
      const oldCashback = await db.cashbackOffer.findMany({ where: { sourceId: source.id } });
      const byZone = offers.some((o) => o.zones?.length);
      const before = oldOffers.filter((o) => o.active && (!byZone || strings(o.zones).includes(zone))).length + oldCashback.filter((c) => c.active).length;
      const count = offers.length + cashback.length;
      // Skyddar mot att en ändrad sida tömmer underlaget.
      if (count === 0) throw new Error("Källan gav inga uppgifter. Sidan kan ha ändrats. Tidigare uppgifter ligger kvar.");
      if (before >= 6 && count < before * 0.4) throw new Error(`Bara ${count} av tidigare ${before} uppgifter hittades. Tidigare uppgifter ligger kvar.`);

      const fetchedAt = new Date();
      const nextOffers = offers.map(({ externalId, ...o }) => ({ ...o, id: `${source.id}:${o.zones?.length ? zone + ":" : ""}${externalId}`, campaignUntil: date(o.campaignUntil), zones: o.zones ?? [], sourceId: source.id }));
      const nextCashback = cashback.map(({ externalId, ...c }) => ({ ...c, id: `${source.id}:${externalId}`, sourceId: source.id }));
      // Det mesta är likadant som i går. Bara ändringar skrivs om, resten får nytt hämtdatum.
      const changed = <T extends { id: string }>(next: T[], old: { id: string }[]) => {
        const was = new Map(old.map((o) => [o.id, o as Record<string, unknown>]));
        return [...new Map(next.map((n) => [n.id, n])).values()].filter((n) => { const o = was.get(n.id); return !o || Object.entries(n).some(([k, v]) => JSON.stringify(o[k] ?? null) !== JSON.stringify(v ?? null)); });
      };
      const gone = (next: { id: string }[], old: { id: string; active: boolean }[]) => { const ids = new Set(next.map((n) => n.id)); return old.filter((o) => o.active && !ids.has(o.id)).map((o) => o.id); };
      const all = { sourceId: source.id };
      const seen = { fetchedAt, active: true };
      for (const o of changed(nextOffers, oldOffers)) await db.offer.upsert({ where: { id: o.id }, create: { ...o, ...seen }, update: { ...o, ...seen } });
      for (const c of changed(nextCashback, oldCashback)) await db.cashbackOffer.upsert({ where: { id: c.id }, create: { ...c, ...seen }, update: { ...c, ...seen } });
      const oldIds = { offer: gone(nextOffers, oldOffers), cashback: gone(nextCashback, oldCashback) };
      const live = { offer: nextOffers.map((o) => o.id), cashback: nextCashback.map((c) => c.id) };
      for (const id of chunks(live.offer)) await db.offer.updateMany({ where: { ...all, id: { in: id } }, data: seen });
      for (const id of chunks(live.cashback)) await db.cashbackOffer.updateMany({ where: { ...all, id: { in: id } }, data: seen });
      for (const id of chunks(oldIds.offer)) await db.offer.updateMany({ where: { id: { in: id } }, data: { active: false } });
      for (const id of chunks(oldIds.cashback)) await db.cashbackOffer.updateMany({ where: { id: { in: id } }, data: { active: false } });
      return { count, message: notes.join(" ") };
    });
/** Startar en hämtning efter svaret. Hos Cloudflare sköts det av ett larm med egen kvot. */
export function syncSoon(options?: Options) {
  if (process.env.AUTO_SYNC === "off") return;
  const kick = (globalThis as { avtal?: { kick?: () => void } }).avtal?.kick;
  if (kick) return kick();
  after(() => runSync(options).catch((e) => console.error("Hämtning misslyckades:", (e as Error).message)));
}
/** För servrar som alltid är igång. Hos Cloudflare gör worker.ts samma sak. */
export function startSchedule() {
  const tick = () => runSync({}).catch((e) => console.error("Schemalagd hämtning misslyckades:", (e as Error).message));
  setTimeout(tick, 5_000);
  setInterval(tick, HOUR);
}
