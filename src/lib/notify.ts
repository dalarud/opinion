import type { Plan } from "@/engine/types";
import { addDays } from "@/engine/dates";
import { db } from "./db";
import { kr, today } from "./format";
import { computePlan } from "./plan";
import { reminders, type Reminder } from "./reminders";

const signature = (p: Plan) => p.slots.flatMap((s) => s.steps.slice(0, 1).map((x) => `${s.slotId}:${x.offerId}`)).join(",");
export type Mail = { subject: string; text: string };

export function digest(items: Reminder[], better: { was: number | null; now: number; steps: string[] } | null): Mail | null {
  if (!items.length && !better) return null;
  const lines: string[] = [];
  if (better) lines.push(`Du kan få troligen ${kr(better.now)} mer över${better.was === null ? "" : ` i stället för ${kr(better.was)}`}.`, ...better.steps, "");
  for (const r of items) lines.push(`${r.date}  ${r.title}`, `            ${r.text}`);
  lines.push("", "Öppna Avtalsagenten för uträkning och länkar. Inget beställs utan att du själv gör det.");
  return { subject: better ? `Bättre avtal hittat: ${kr(better.now)}` : items.length === 1 ? items[0].title : `${items.length} saker att göra`, text: lines.join("\n") };
}

/** Vad som är nytt sedan förra mejlet. Anropa done när mejlet är lämnat till avsändaren. */
export async function pendingMail(): Promise<{ mail: Mail; done: () => Promise<void> } | null> {
  const r = await computePlan();
  if (!r) return null;
  const { plan, household, built } = r;
  const sig = signature(plan);
  const likelyOre = plan.net.likely;
  const last = await db.planSnapshot.findFirst({ where: { householdId: household.id }, orderBy: { createdAt: "desc" } });
  if (!built.missing.length && (!last || last.steps !== sig || last.likelyOre !== likelyOre))
    await db.planSnapshot.create({ data: { householdId: household.id, likelyOre, steps: sig } });
  const told = await db.planSnapshot.findFirst({ where: { householdId: household.id, notified: true }, orderBy: { createdAt: "desc" } });
  const better = !built.missing.length && sig !== "" && told?.steps !== sig && likelyOre - (told?.likelyOre ?? 0) >= household.minGainOre;

  const soon = reminders(household.contracts, household.claims, plan, today()).filter((x) => x.kind !== "plan" && x.date <= addDays(today(), 7));
  const sent = new Set((await db.sentNotice.findMany({ where: { key: { in: soon.map((x) => x.key) } } })).map((x) => x.key));
  const fresh = soon.filter((x) => !sent.has(x.key));
  const steps = plan.slots.flatMap((s) => s.steps.slice(0, 1).map((x) => `${s.label}: byt från ${x.fromProvider} till ${x.provider}, ${x.name}.`));
  const mail = digest(fresh, better ? { was: told?.likelyOre ?? null, now: likelyOre, steps } : null);
  if (!mail) return null;
  return {
    mail,
    async done() {
      await db.sentNotice.createMany({ data: [...new Set(fresh.map((x) => x.key))].map((key) => ({ key })) });
      if (better) await db.planSnapshot.create({ data: { householdId: household.id, likelyOre, steps: sig, notified: true } });
    },
  };
}

/** Med egen mejlserver skickas mejlet härifrån. Annars hämtar mejlskriptet det. */
export async function notify(): Promise<void> {
  const { SMTP_URL, MAIL_TO, MAIL_FROM } = process.env;
  const p = await pendingMail();
  if (!p || !SMTP_URL || !MAIL_TO) return;
  const { default: nodemailer } = await import("nodemailer");
  await nodemailer.createTransport(SMTP_URL).sendMail({ from: MAIL_FROM || MAIL_TO, to: MAIL_TO, ...p.mail });
  await p.done();
}
