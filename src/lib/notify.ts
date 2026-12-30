import nodemailer from "nodemailer";
import type { Plan } from "@/engine/types";
import { addDays } from "@/engine/dates";
import { db } from "./db";
import { kr, today } from "./format";
import { computePlan } from "./plan";
import { reminders, type Reminder } from "./reminders";

const signature = (p: Plan) => p.slots.flatMap((s) => s.steps.slice(0, 1).map((x) => `${s.slotId}:${x.offerId}`)).join(",");

export function digest(items: Reminder[], better: { was: number; now: number } | null): { subject: string; text: string } | null {
  if (!items.length && !better) return null;
  const lines: string[] = [];
  if (better) lines.push(`En bättre plan finns: troligen ${kr(better.now)} i stället för ${kr(better.was)}.`, "");
  for (const r of items) lines.push(`${r.date}  ${r.title}`, `            ${r.text}`);
  lines.push("", "Öppna Avtalsagenten för uträkning och länkar. Inget beställs utan att du själv gör det.");
  return { subject: better ? `Bättre plan: ${kr(better.now)}` : `${items.length} saker att göra`, text: lines.join("\n") };
}

/** Sparar planens värde och mejlar om något viktigt är nytt. */
export async function notify(): Promise<void> {
  const r = await computePlan();
  if (!r || r.built.missing.length) return;
  const { plan, household } = r;
  const last = await db.planSnapshot.findFirst({ where: { householdId: household.id }, orderBy: { createdAt: "desc" } });
  const sig = signature(plan);
  const changed = last && last.steps !== sig && plan.net.likely - last.likelyOre >= household.minGainOre;
  if (!last || last.steps !== sig || last.likelyOre !== plan.net.likely)
    await db.planSnapshot.create({ data: { householdId: household.id, likelyOre: plan.net.likely, steps: sig } });

  const { SMTP_URL, MAIL_TO, MAIL_FROM } = process.env;
  if (!SMTP_URL || !MAIL_TO) return;
  const soon = reminders(household.contracts, household.claims, plan, today()).filter((x) => x.date <= addDays(today(), 7));
  const sent = new Set((await db.sentNotice.findMany({ where: { key: { in: soon.map((x) => x.key) } } })).map((x) => x.key));
  const fresh = soon.filter((x) => !sent.has(x.key));
  const mail = digest(fresh, changed ? { was: last.likelyOre, now: plan.net.likely } : null);
  if (!mail) return;
  await nodemailer.createTransport(SMTP_URL).sendMail({ from: MAIL_FROM || MAIL_TO, to: MAIL_TO, ...mail });
  await db.sentNotice.createMany({ data: fresh.map((x) => ({ key: x.key })), skipDuplicates: true });
}
