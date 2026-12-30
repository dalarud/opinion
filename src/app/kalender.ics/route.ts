import { today } from "@/lib/format";
import { computePlan } from "@/lib/plan";
import { requireLogin } from "@/lib/session";
import { reminders, toIcs } from "@/lib/reminders";
export async function GET() {
  await requireLogin();
  const r = await computePlan();
  if (!r) return new Response("Inget hushåll finns", { status: 404 });
  return new Response(toIcs(reminders(r.household.contracts, r.household.claims, r.plan, today()), new Date()), {
    headers: { "content-type": "text/calendar; charset=utf-8", "content-disposition": 'attachment; filename="avtalsagenten.ics"', "cache-control": "no-store" },
  });
}
