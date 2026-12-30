"use server";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { addMonths } from "@/engine/dates";
import { db } from "@/lib/db";
import { isoDate, today } from "@/lib/format";
import {
  cashbackSchema, check, contractSchema, date, firstError, kronor, offerSchema, offersFromCsv, optDate, optKronor, optText, text, whole, type OfferInput,
} from "@/lib/input";
import { computePlan } from "@/lib/plan";
import { providerKey } from "@/lib/provider";
import { fillUnknown, runSync } from "@/lib/sync";

export type State = { error?: string; ok?: string };
type Action = (prev: State, form: FormData) => Promise<State>;
const at = (iso: string) => new Date(iso + "T00:00:00Z");
const plain = (f: FormData) => Object.fromEntries([...f.entries()].filter(([k]) => !k.startsWith("$")));
const refresh = () => revalidatePath("/", "layout");
const household = async () => {
  const h = await db.household.findFirst();
  if (!h) redirect("/start");
  return h;
};
const background = () => process.env.AUTO_SYNC !== "off" && void runSync().catch((e) => console.error("Hämtning misslyckades:", e.message));

const usage = z.object({
  zone: z.enum(["SE1", "SE2", "SE3", "SE4"], { error: "Välj elområde" }),
  annualKwh: whole("Årsförbrukning", 99_999).refine((n) => n >= 100, "Årsförbrukningen måste vara minst 100 kWh"),
  electricHeating: check,
});
const preferences = z.object({
  mode: z.enum(["MAXA", "LAGOM", "TRYGG"], { error: "Välj läge" }),
  minGainOre: kronor("Minsta vinst"),
  horizonMonths: whole("Planens längd", 24).refine((n) => n >= 12, "Planen kan vara 12 till 24 månader"),
  hourlyRateOre: kronor("Timvärde"),
  minutesPerSwitch: whole("Minuter per byte", 600),
  maxBindingMonths: whole("Bindningstid", 36),
  campaignsRecur: check, avoidComplaints: check, allowSpot: check, allowFixed: check,
}).refine((p) => p.allowSpot || p.allowFixed, "Välj minst en form av elavtal");

/** Första gången: allt skickas på en gång från de fem stegen. */
export const createHousehold: Action = async (_, form) => {
  if (await db.household.findFirst()) redirect("/");
  let data: Record<string, unknown>;
  try { data = JSON.parse(String(form.get("payload"))); } catch { return { error: "Något gick fel. Försök igen." }; }
  const schema = z.object({
    usage, mode: z.enum(["MAXA", "LAGOM", "TRYGG"]), minGainOre: kronor("Minsta vinst"),
    contracts: z.array(contractSchema).min(1, "Lägg in minst ett avtal").max(12),
    history: z.array(z.object({ provider: text("tidigare leverantör", 80), endedAt: date })).max(50),
    cards: z.array(z.object({ name: text("kortets namn", 60), percent: z.unknown() })).max(10),
    cashbackSites: z.array(text("cashbacksajt", 60)).max(10),
  });
  const r = schema.safeParse(data);
  if (!r.success) return { error: firstError(r.error) };
  const d = r.data;
  const cards = [];
  for (const c of d.cards) {
    const p = percent.safeParse(c.percent);
    if (!p.success) return { error: firstError(p.error) };
    cards.push({ name: c.name, bonusBp: p.data });
  }
  await db.household.create({
    data: {
      ...d.usage, mode: d.mode, minGainOre: d.minGainOre, cashbackSites: d.cashbackSites,
      contracts: { create: d.contracts.map((c) => ({ ...c, slot: randomUUID() })) },
      history: { create: d.history }, cards: { create: cards },
    },
  });
  background();
  refresh();
  redirect("/");
};
const percent = z.preprocess((v) => Number(String(v ?? "").replace(",", ".").replace("%", "") || NaN), z.number({ error: "Bonusen måste vara ett tal i procent" }).min(0).max(10, "Bonusen är för hög. Skriv till exempel 1 för 1 %")).transform((n) => Math.round(n * 100));

export const saveContract: Action = async (_, form) => {
  const h = await household();
  const r = contractSchema.safeParse(plain(form));
  if (!r.success) return { error: firstError(r.error) };
  const id = String(form.get("id") ?? "");
  const source = { sourceText: "Din uppgift", sourceUrl: null };
  if (id) await db.contract.update({ where: { id, householdId: h.id }, data: { ...r.data, ...source } });
  else await db.contract.create({ data: { ...r.data, householdId: h.id, slot: randomUUID() } });
  await fillUnknown();
  refresh();
  redirect("/avtal");
};

export const deleteContract: Action = async (_, form) => {
  const h = await household();
  const c = await db.contract.findFirst({ where: { id: String(form.get("id")), householdId: h.id } });
  if (!c) return { error: "Avtalet finns inte" };
  await db.$transaction([
    db.contract.delete({ where: { id: c.id } }),
    // Tar man bort ett nytt avtal blir det förra ditt avtal igen.
    ...(c.startDate ? [db.contract.updateMany({ where: { householdId: h.id, slot: c.slot, endDate: c.startDate }, data: { endDate: null } })] : []),
  ]);
  refresh();
  redirect("/avtal");
};

export const addHistory: Action = async (_, form) => {
  const h = await household();
  const r = z.object({ provider: text("leverantör", 80), endedAt: date }).safeParse(plain(form));
  if (!r.success) return { error: firstError(r.error) };
  await db.providerHistory.create({ data: { ...r.data, householdId: h.id } });
  refresh();
  return { ok: "Leverantören är tillagd" };
};
export const deleteHistory: Action = async (_, form) => {
  await db.providerHistory.deleteMany({ where: { id: String(form.get("id")) } });
  refresh();
  return { ok: "Borttagen" };
};
export const addCard: Action = async (_, form) => {
  const h = await household();
  const r = z.object({ name: text("kortets namn", 60), percent, onEl: check, onMobil: check }).safeParse(plain(form));
  if (!r.success) return { error: firstError(r.error) };
  const { percent: bonusBp, ...c } = r.data;
  await db.card.create({ data: { ...c, bonusBp, householdId: h.id } });
  refresh();
  return { ok: "Kortet är tillagt" };
};
export const deleteCard: Action = async (_, form) => {
  await db.card.deleteMany({ where: { id: String(form.get("id")) } });
  refresh();
  return { ok: "Borttaget" };
};

export const saveSettings: Action = async (_, form) => {
  const h = await household();
  const raw = plain(form);
  const u = usage.safeParse(raw), p = preferences.safeParse(raw);
  if (!u.success) return { error: firstError(u.error) };
  if (!p.success) return { error: firstError(p.error) };
  const cashbackSites = [...new Set(String(raw.cashbackSites ?? "").split(",").map((s) => s.trim()).filter(Boolean))].slice(0, 10);
  await db.household.update({ where: { id: h.id }, data: { ...u.data, ...p.data, cashbackSites } });
  // Elpriserna beror på elområde och förbrukning.
  if (h.zone !== u.data.zone || h.annualKwh !== u.data.annualKwh) background();
  refresh();
  return { ok: "Inställningarna är sparade och planen är uträknad på nytt" };
};

export const syncNow: Action = async () => {
  await household();
  await runSync();
  refresh();
  return { ok: "Hämtningen är klar. Se resultatet för varje källa nedan" };
};

const storeOffers = (offers: OfferInput[], sourceId: string) =>
  db.$transaction(offers.map((o) => {
    const id = `${sourceId}:${providerKey(o.provider)}:${providerKey(o.name)}`;
    const data = { ...o, sourceId, fetchedAt: new Date(), active: true };
    return db.offer.upsert({ where: { id }, create: { id, ...data }, update: data });
  }));

export const saveOffer: Action = async (_, form) => {
  const r = offerSchema.safeParse(plain(form));
  if (!r.success) return { error: firstError(r.error) };
  await storeOffers([r.data], "egen");
  refresh();
  return { ok: `${r.data.provider} ${r.data.name} är sparat` };
};
export const importOffers: Action = async (_, form) => {
  const file = form.get("file");
  if (!(file instanceof File) || !file.size) return { error: "Välj en CSV-fil" };
  if (file.size > 1_000_000) return { error: "Filen är för stor" };
  try {
    const { offers, errors } = offersFromCsv(await file.text());
    if (errors.length) return { error: `Inget importerades. ${errors.slice(0, 5).join(". ")}` };
    await storeOffers(offers, "egen");
    refresh();
    return { ok: `${offers.length} erbjudanden importerades` };
  } catch (e) { return { error: (e as Error).message }; }
};
export const saveCashbackOffer: Action = async (_, form) => {
  const r = cashbackSchema.safeParse(plain(form));
  if (!r.success) return { error: firstError(r.error) };
  const d = r.data;
  const id = `egen:${providerKey(d.site)}:${providerKey(d.provider)}:${d.category}`;
  const data = { ...d, sourceId: "egen", fetchedAt: new Date(), active: true };
  const h = await household();
  await db.$transaction([
    db.cashbackOffer.upsert({ where: { id }, create: { id, ...data }, update: data }),
    ...(h.cashbackSites.includes(d.site) ? [] : [db.household.update({ where: { id: h.id }, data: { cashbackSites: [...h.cashbackSites, d.site] } })]),
  ]);
  refresh();
  return { ok: "Cashbacken är sparad" };
};
export const deleteOffer: Action = async (_, form) => {
  const id = String(form.get("id"));
  await db.offer.deleteMany({ where: { id, sourceId: "egen" } });
  await db.cashbackOffer.deleteMany({ where: { id, sourceId: "egen" } });
  refresh();
  return { ok: "Borttaget" };
};

/** Användaren har själv beställt. Vi uppdaterar bara registret. */
export const orderStep: Action = async (_, form) => {
  const h = await household();
  const r = z.object({ slot: text("avtal"), offerId: text("erbjudande", 300).or(z.string().max(300)), orderedAt: date, startDate: date, orderRef: optText(60), viaCashback: check }).safeParse(plain(form));
  if (!r.success) return { error: firstError(r.error) };
  const d = r.data;
  if (d.startDate < d.orderedAt) return { error: "Startdatum kan inte ligga före beställningen" };
  const result = await computePlan();
  const slot = result?.plan.slots.find((s) => s.slotId === d.slot);
  const step = slot?.steps[0];
  const offer = await db.offer.findUnique({ where: { id: d.offerId } });
  const old = await db.contract.findFirst({ where: { householdId: h.id, slot: d.slot, endDate: null }, orderBy: { startDate: { sort: "desc", nulls: "last" } } });
  if (!offer || !old || step?.offerId !== d.offerId) return { error: "Planen har ändrats sedan du öppnade sidan. Gå tillbaka till planen och kontrollera." };
  const start = isoDate(d.startDate);
  const campaign = step.variant === "kampanj" && offer.campaignMonths;
  const binding = offer.bindingMonths ? at(addMonths(start, offer.bindingMonths)) : null;
  await db.$transaction(async (tx) => {
    await tx.contract.update({ where: { id: old.id }, data: { endDate: d.startDate } });
    const c = await tx.contract.create({ data: {
      householdId: h.id, slot: old.slot, label: old.label, category: old.category, dataGb: old.dataGb, provider: offer.provider, name: offer.name,
      feeOre: offer.feeOre, energyType: offer.energyType, energyMilli: offer.energyMilli,
      campaignFeeOre: campaign ? offer.campaignFeeOre : null, campaignMilli: campaign ? offer.campaignMilli : null,
      campaignUntil: campaign ? at(addMonths(start, offer.campaignMonths!)) : null,
      bindingUntil: binding, fixedUntil: offer.energyType === "fixed" ? binding : null, noticeDays: offer.noticeDays,
      exitFeeType: offer.exitFeeType, exitFeeOre: offer.exitFeeOre, startDate: d.startDate,
      sourceText: `${offer.provider}: ${offer.name}`, sourceUrl: offer.url,
    } });
    if (d.viaCashback)
      for (const x of step.cashback) {
        const co = await tx.cashbackOffer.findUnique({ where: { id: x.id } });
        await tx.cashbackClaim.create({ data: {
          householdId: h.id, contractId: c.id, site: x.site, provider: offer.provider, amountOre: x.amountOre, orderedAt: d.orderedAt, orderRef: d.orderRef,
          claimDays: co?.claimDays, approvalDays: co?.approvalDays, keepUntil: x.keepUntil ? at(x.keepUntil) : null,
        } });
      }
  });
  refresh();
  redirect("/avtal?bytt=1");
};

export const addClaim: Action = async (_, form) => {
  const h = await household();
  const r = z.object({ site: text("cashbacksajt", 60), provider: text("butik", 80), amountOre: kronor("Belopp"), orderedAt: date, orderRef: optText(60) }).safeParse(plain(form));
  if (!r.success) return { error: firstError(r.error) };
  if (isoDate(r.data.orderedAt) > today()) return { error: "Köpdatum kan inte ligga i framtiden" };
  await db.cashbackClaim.create({ data: { ...r.data, householdId: h.id, claimDays: providerKey(r.data.site) === "refunder" ? 60 : null } });
  refresh();
  return { ok: "Cashbacken bevakas nu" };
};
export const updateClaim: Action = async (_, form) => {
  const h = await household();
  const r = z.object({ id: z.string(), status: z.enum(["FORVANTAD", "REGISTRERAD", "GODKAND", "UTBETALD", "UTEBLIVEN"]), paidOre: optKronor("Utbetalt belopp"), claimedAt: optDate, orderRef: optText(60) }).safeParse(plain(form));
  if (!r.success) return { error: firstError(r.error) };
  const { id, ...data } = r.data;
  await db.cashbackClaim.update({ where: { id, householdId: h.id }, data });
  refresh();
  return { ok: "Sparat" };
};
export const deleteClaim: Action = async (_, form) => {
  await db.cashbackClaim.deleteMany({ where: { id: String(form.get("id")) } });
  refresh();
  return { ok: "Borttagen" };
};

export const addSaving: Action = async (_, form) => {
  const h = await household();
  const r = z.object({ label: text("vad du sparar på", 80), category: z.enum(["el", "mobil", "annat"]), yearlyOre: kronor("Belopp") }).safeParse(plain(form));
  if (!r.success) return { error: firstError(r.error) };
  await db.ownSaving.create({ data: { ...r.data, householdId: h.id } });
  refresh();
  return { ok: "Tillagd" };
};
export const deleteSaving: Action = async (_, form) => {
  await db.ownSaving.deleteMany({ where: { id: String(form.get("id")) } });
  refresh();
  return { ok: "Borttagen" };
};

export const deleteEverything: Action = async (_, form) => {
  if (String(form.get("confirm")).trim().toUpperCase() !== "RADERA") return { error: "Skriv RADERA för att bekräfta" };
  await db.$transaction([db.household.deleteMany(), db.sentNotice.deleteMany(), db.offer.deleteMany({ where: { sourceId: "egen" } }), db.cashbackOffer.deleteMany({ where: { sourceId: "egen" } })]);
  refresh();
  redirect("/start");
};
