import { createHash, randomUUID } from "node:crypto";
import type { Contract, Prisma } from "@prisma/client";
import { addDays, addMonths, daysBetween } from "@/engine/dates";
import { db } from "@/lib/db";
import { isoDate, isoOrNull, kr, longDate } from "@/lib/format";
import { providerKey } from "@/lib/provider";
import { fillUnknown } from "@/lib/sync";
import { parseMail, type Finding, type FoundContract, type Known, type Mail } from "./parse";

const at = (iso: string | null) => (iso ? new Date(iso + "T00:00:00Z") : null);
const GUESSED_START = "Startdatumet är uppskattat.";
const same = (a: string, b: string) => providerKey(a) === providerKey(b);
const near = (a: Date | null, iso: string, days: number) => !!a && Math.abs(daysBetween(isoDate(a), iso)) <= days;
const notes = (list: string[]) => [...new Set(list)].filter(Boolean).join(" ");
export const mailKey = (id: string) => createHash("sha256").update(id).digest("hex").slice(0, 32);

/** Elavtal avlöser varandra. Varje avtal slutar när nästa börjar. */
async function lineUp(householdId: string) {
  const list = await db.contract.findMany({ where: { householdId, category: "el" } });
  for (const slot of new Set(list.map((c) => c.slot))) {
    const inOrder = list.filter((c) => c.slot === slot).sort((a, b) => (a.startDate?.getTime() ?? 0) - (b.startDate?.getTime() ?? 0));
    for (const [i, c] of inOrder.entries()) {
      const endDate = inOrder[i + 1]?.startDate ?? null;
      if (isoOrNull(c.endDate) !== isoOrNull(endDate)) await db.contract.update({ where: { id: c.id }, data: { endDate } });
    }
  }
}

function dataOf(c: FoundContract, start: string, old?: Contract): Partial<Prisma.ContractUncheckedCreateInput> {
  const until = c.campaignUntil ?? (c.campaignMonths ? addMonths(start, c.campaignMonths) : null);
  const binding = c.bindingMonths ? addMonths(start, c.bindingMonths) : null;
  const all = {
    name: c.name || undefined, feeOre: c.feeOre ?? undefined, campaignFeeOre: c.campaignFeeOre ?? undefined, campaignMilli: c.campaignMilli ?? undefined,
    campaignUntil: at(until) ?? undefined, energyType: c.energyType ?? undefined, energyMilli: c.energyMilli ?? undefined,
    bindingUntil: at(binding) ?? undefined, fixedUntil: c.energyType === "fixed" ? at(binding) ?? undefined : undefined,
    noticeDays: c.noticeDays ?? undefined, dataGb: c.dataGb ?? undefined, importRef: c.ref ?? undefined,
  };
  return { ...all, note: notes([...(old?.note.split(/(?<=\.) /) ?? []).filter((x) => !(x.startsWith("Påslaget") && c.energyMilli !== null)), ...c.notes]) };
}

async function saveContract(householdId: string, c: FoundContract, mail: Mail): Promise<string> {
  const day = mail.date.slice(0, 10);
  const all = await db.contract.findMany({ where: { householdId, category: c.category } });
  const about = c.startDate ?? day;
  const old = all.find((x) => c.ref && x.importRef === c.ref) ?? all.find((x) => same(x.provider, c.provider) && !(c.category === "mobil" && c.ref && x.importRef) &&
    (near(x.startDate, about, 100) || (!x.startDate && !x.endDate)) && (c.category === "el" || (x.name === c.name && x.feeOre === c.feeOre)));
  const sourceText = `${c.provider}, mejl ${longDate(day)}`;
  if (old) {
    // Det du själv har rättat skrivs aldrig över.
    if (old.sourceText === "Din uppgift") return `${c.provider}: fanns redan`;
    const guessed = old.note.includes(GUESSED_START) || !old.startDate;
    const start = guessed && c.startDate ? c.startDate : isoOrNull(old.startDate) ?? about;
    const data = dataOf(c, start, old);
    if (guessed && c.startDate) data.note = notes([String(data.note ?? "").replace(GUESSED_START, "").trim()]);
    await db.contract.update({ where: { id: old.id }, data: { ...data, startDate: at(start), sourceText } });
    return `${c.provider}: avtalet uppdaterades`;
  }
  const start = c.startDate ?? (c.category === "el" ? addDays(day, 21) : day);
  const taken = new Set(all.map((x) => x.label));
  let label = c.label;
  for (let i = 2; c.category === "mobil" && taken.has(label); i++) label = `${c.label} ${i}`;
  const data = dataOf(c, start);
  const created = await db.contract.create({ data: {
    ...data, householdId, category: c.category, provider: c.provider, label, feeOre: c.feeOre ?? 0, startDate: at(start), sourceText, locked: c.locked,
    slot: c.category === "el" ? all.find((x) => !x.endDate)?.slot ?? all[0]?.slot ?? randomUUID() : randomUUID(),
    note: notes([String(data.note ?? ""), ...(c.startDate || c.category === "mobil" ? [] : [GUESSED_START]), ...(c.feeOre === null ? ["Månadsavgiften stod inte i avtalet."] : [])]),
  } });
  // Cashbackens mejl kommer ofta före avtalets.
  const loose = (await db.cashbackClaim.findMany({ where: { householdId, contractId: null } })).filter((x) => same(x.provider, c.provider) && near(x.orderedAt, start, 100));
  if (loose.length) await db.cashbackClaim.updateMany({ where: { id: { in: loose.map((x) => x.id) } }, data: { contractId: created.id } });
  return `${c.provider}: nytt avtal`;
}

async function saveSwitch(householdId: string, f: Extract<Finding, { kind: "byte" }>): Promise<string> {
  const all = await db.contract.findMany({ where: { householdId, category: "el" } });
  const old = all.find((x) => same(x.provider, f.provider) && near(x.startDate, f.startDate, 100));
  if (old) {
    const moved = daysBetween(isoDate(old.startDate!), f.startDate);
    const shift = (d: Date | null) => (d && moved ? at(addDays(isoDate(d), moved)) : d);
    await db.contract.update({ where: { id: old.id }, data: {
      startDate: at(f.startDate), campaignUntil: shift(old.campaignUntil), bindingUntil: shift(old.bindingUntil), fixedUntil: shift(old.fixedUntil),
      note: old.note.replace(GUESSED_START, "").trim(),
    } });
  } else
    await db.contract.create({ data: {
      householdId, category: "el", provider: f.provider, label: "El hemma", feeOre: 0, energyType: "spot", startDate: at(f.startDate),
      slot: all.find((x) => !x.endDate)?.slot ?? all[0]?.slot ?? randomUUID(), sourceText: "Besked från elnätsbolaget", note: "Kontrollera priset. Bara bytet är bekräftat.",
    } });
  return `${f.provider}: startar ${longDate(f.startDate)}`;
}

async function saveCashback(householdId: string, f: Extract<Finding, { kind: "cashback" }>): Promise<string> {
  const all = (await db.cashbackClaim.findMany({ where: { householdId, site: f.site }, orderBy: { orderedAt: "desc" } })).filter((c) => same(c.provider, f.provider));
  const word = { REGISTRERAD: "registrerad", GODKAND: "godkänd", UTEBLIVEN: "nekad" }[f.status];
  const open = all.find((c) => {
    const days = daysBetween(isoDate(c.orderedAt), f.date.slice(0, 10));
    return f.status === "REGISTRERAD" ? days >= 0 && days <= 30 : ["FORVANTAD", "REGISTRERAD"].includes(c.status) && days >= 0 && days <= 400;
  });
  if (open) {
    if (f.status === "REGISTRERAD" && open.status !== "FORVANTAD") return `${f.site}: ${f.provider} fanns redan`;
    await db.cashbackClaim.update({ where: { id: open.id }, data: { status: f.status, amountOre: f.amountOre } });
  } else {
    const contracts = await db.contract.findMany({ where: { householdId } });
    const contract = contracts.find((c) => same(c.provider, f.provider) && near(c.startDate, f.date.slice(0, 10), 100));
    await db.cashbackClaim.create({ data: {
      householdId, contractId: contract?.id, site: f.site, provider: f.provider, amountOre: f.amountOre, orderedAt: at(f.date.slice(0, 10))!, status: f.status, claimDays: 60, approvalDays: 60,
    } });
  }
  return `${f.site}: ${kr(f.amountOre)} från ${f.provider} ${word}`;
}

/** Läser mejlen i tidsordning. Bara resultatet sparas, aldrig mejltexten eller bilagorna. */
export async function importMails(mails: Mail[]): Promise<string[]> {
  const h = await db.household.findFirst();
  if (!h) throw new Error("Fyll i elområde först");
  const offers = await db.offer.findMany({ distinct: ["provider"], select: { provider: true, category: true } });
  const known: Known = offers.map((o) => ({ name: o.provider, category: o.category as "el" | "mobil" }));
  const out: string[] = [];
  for (const mail of [...mails].sort((a, b) => a.date.localeCompare(b.date))) {
    const id = mailKey(mail.id);
    if (await db.importedMail.findUnique({ where: { id } })) continue;
    const results: string[] = [];
    for (const f of parseMail(mail, known)) {
      if (f.kind === "avtal") results.push(await saveContract(h.id, f, mail));
      else if (f.kind === "byte") results.push(await saveSwitch(h.id, f));
      else if (f.kind === "cashback") results.push(await saveCashback(h.id, f));
      else if (h.kwhGuessed && f.annualKwh >= 100 && f.annualKwh < 100_000) {
        await db.household.update({ where: { id: h.id }, data: { annualKwh: f.annualKwh, kwhGuessed: false } });
        results.push(`Årsförbrukning: ${f.annualKwh.toLocaleString("sv-SE")} kWh`);
      }
    }
    if (results.length) await lineUp(h.id);
    // Mejl utan avtal får bara en kontrollsumma, så att de inte läses igen.
    await db.importedMail.create({ data: { id, householdId: h.id, receivedAt: at(mail.date.slice(0, 10))!, title: results.length ? results[0].split(":")[0] : "", result: results.join(". ") } });
    out.push(...results);
  }
  if (out.length) await fillUnknown();
  return out;
}
