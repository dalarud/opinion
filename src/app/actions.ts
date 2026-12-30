"use server";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { addMonths } from "@/engine/dates";
import { importMails } from "@/import/apply";
import { readMail } from "@/import/read";
import { appsScript } from "@/import/script";
import { access, COOKIE, newSession, passwordOk } from "@/lib/auth";
import { db } from "@/lib/db";
import { isoDate, today } from "@/lib/format";
import {
  cashbackSchema, check, contractSchema, date, firstError, kronor, offerSchema, offersFromCsv, optDate, optKronor, optText, optWhole, text, whole, type OfferInput,
} from "@/lib/input";
import { computePlan } from "@/lib/plan";
import { providerKey } from "@/lib/provider";
import { requireLogin } from "@/lib/session";
import { fillUnknown, runSync } from "@/lib/sync";

export type State = { error?: string; ok?: string; script?: string };
type Action = (prev: State, form: FormData) => Promise<State>;
const at = (iso: string) => new Date(iso + "T00:00:00Z");
const plain = (f: FormData) => Object.fromEntries([...f.entries()].filter(([k]) => !k.startsWith("$")));
const refresh = () => revalidatePath("/", "layout");
/** Åtgärder går att anropa direkt, så varje åtgärd kontrollerar inloggningen själv. */
const household = async () => {
  await requireLogin();
  const h = await db.household.findFirst();
  if (!h) redirect("/start");
  return h;
};
const background = () => {
  if (process.env.AUTO_SYNC !== "off") after(() => runSync().catch((e) => console.error("Hämtning misslyckades:", e.message)));
};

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
export const login: Action = async (_, form) => {
  if (access() !== "password") redirect("/");
  const recent = { at: { gt: new Date(Date.now() - 15 * 60_000) } };
  if ((await db.loginAttempt.count({ where: recent })) >= 15) return { error: "För många försök. Vänta en kvart." };
  if (!passwordOk(String(form.get("password") ?? ""))) {
    await db.loginAttempt.create({ data: {} });
    return { error: "Fel lösenord" };
  }
  await db.loginAttempt.deleteMany();
  const { value, maxAge } = newSession();
  (await cookies()).set(COOKIE, value, { httpOnly: true, sameSite: "lax", secure: (await headers()).get("x-forwarded-proto") === "https", path: "/", maxAge });
  redirect("/");
};
export const logout: Action = async () => {
  (await cookies()).delete(COOKIE);
  redirect("/logga-in");
};

/** Används tills användaren har fyllt i sin egen siffra. Appen visar att den är ett antagande. */
const GUESS_KWH = { villa: 15_000, hus: 10_000, lagenhet: 2_000 };
export const createHousehold: Action = async (_, form) => {
  await requireLogin();
  if (await db.household.findFirst()) redirect("/");
  const raw = plain(form);
  const r = z.object({
    zone: usage.shape.zone, home: z.enum(["villa", "hus", "lagenhet"], { error: "Välj hur du bor" }),
    annualKwh: optWhole("Årsförbrukning", 99_999).refine((n) => n === null || n >= 100, "Årsförbrukningen måste vara minst 100 kWh"), refunder: check,
  }).safeParse(raw);
  if (!r.success) return { error: firstError(r.error) };
  const d = r.data;
  await db.household.create({ data: {
    zone: d.zone, annualKwh: d.annualKwh ?? GUESS_KWH[d.home], kwhGuessed: d.annualKwh === null, electricHeating: d.home === "villa", mode: "LAGOM", minGainOre: 50_000, cashbackSites: d.refunder ? ["Refunder"] : [],
  } });
  background();
  refresh();
  redirect("/hamta");
};
export const saveKwh: Action = async (_, form) => {
  const h = await household();
  const r = z.object({ annualKwh: usage.shape.annualKwh }).safeParse(plain(form));
  if (!r.success) return { error: firstError(r.error) };
  await db.household.update({ where: { id: h.id }, data: { ...r.data, kwhGuessed: false } });
  background();
  refresh();
  return { ok: "Sparat. Planen är uträknad på nytt" };
};

/** Skapar en ny nyckel. Bara dess kontrollsumma sparas, så skriptet går inte att visa igen. */
export const createImportKey: Action = async () => {
  const h = await household();
  const key = randomBytes(32).toString("base64url");
  await db.household.update({ where: { id: h.id }, data: { importHash: createHash("sha256").update(key).digest("hex") } });
  const head = await headers();
  const host = head.get("x-forwarded-host") ?? head.get("host");
  refresh();
  return { ok: "Skriptet är klart. Kopiera det nu, det visas bara en gång", script: appsScript(`${head.get("x-forwarded-proto") ?? "http"}://${host}/api/import`, key) };
};
export const importUpload: Action = async (_, form) => {
  await household();
  const files = form.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
  const text = String(form.get("text") ?? "").slice(0, 100_000);
  if (!files.length && !text.trim()) return { error: "Välj en PDF eller klistra in text" };
  if (files.length > 10 || files.reduce((a, f) => a + f.size, 0) > 4_000_000) return { error: "Filerna är för stora. Ta färre åt gången" };
  const base = { from: "", subject: "", date: new Date().toISOString(), text: "", files: [] };
  const id = (x: Uint8Array | string) => "uppladdat:" + createHash("sha256").update(x).digest("hex");
  const raw = [];
  for (const f of files) {
    const data = new Uint8Array(await f.arrayBuffer());
    raw.push({ ...base, id: id(data), files: [{ name: "avtal.pdf", data }] });
  }
  if (text.trim()) raw.push({ ...base, id: id(text), text });
  const found = await importMails(await Promise.all(raw.map(readMail)));
  refresh();
  return found.length ? { ok: found.join(". ") } : { error: "Vi hittade inget nytt avtal i det du lämnade. Lägg in det själv under Avtal." };
};

const percent = z.preprocess((v) => Number(String(v ?? "").replace(",", ".").replace("%", "") || NaN), z.number({ error: "Bonusen måste vara ett tal i procent" }).min(0).max(10, "Bonusen är för hög. Skriv till exempel 1 för 1 %")).transform((n) => Math.round(n * 100));

export const saveContract: Action = async (_, form) => {
  const h = await household();
  const r = contractSchema.safeParse(plain(form));
  if (!r.success) return { error: firstError(r.error) };
  const id = String(form.get("id") ?? "");
  const source = { sourceText: "Din uppgift", sourceUrl: null, note: "" };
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
  await requireLogin();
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
  await requireLogin();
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
  await db.household.update({ where: { id: h.id }, data: { ...u.data, ...p.data, cashbackSites, ...(h.annualKwh !== u.data.annualKwh ? { kwhGuessed: false } : {}) } });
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
  await requireLogin();
  const r = offerSchema.safeParse(plain(form));
  if (!r.success) return { error: firstError(r.error) };
  await storeOffers([r.data], "egen");
  refresh();
  return { ok: `${r.data.provider} ${r.data.name} är sparat` };
};
export const importOffers: Action = async (_, form) => {
  await requireLogin();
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
  await requireLogin();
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
  await requireLogin();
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
export const payApproved: Action = async () => {
  const h = await household();
  const { count } = await db.cashbackClaim.updateMany({ where: { householdId: h.id, status: "GODKAND" }, data: { status: "UTBETALD" } });
  refresh();
  return { ok: `${count} markerade som utbetalda` };
};
export const deleteClaim: Action = async (_, form) => {
  await requireLogin();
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
  await requireLogin();
  await db.ownSaving.deleteMany({ where: { id: String(form.get("id")) } });
  refresh();
  return { ok: "Borttagen" };
};

export const deleteEverything: Action = async (_, form) => {
  await requireLogin();
  if (String(form.get("confirm")).trim().toUpperCase() !== "RADERA") return { error: "Skriv RADERA för att bekräfta" };
  await db.$transaction([db.household.deleteMany(), db.sentNotice.deleteMany(), db.offer.deleteMany({ where: { sourceId: "egen" } }), db.cashbackOffer.deleteMany({ where: { sourceId: "egen" } })]);
  refresh();
  redirect("/start");
};
