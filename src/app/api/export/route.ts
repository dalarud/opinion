import { db } from "@/lib/db";
import { requireLogin } from "@/lib/session";
export async function GET() {
  await requireLogin();
  const household = await db.household.findFirst({ include: { contracts: true, history: true, cards: true, claims: true, ownSavings: true, snapshots: true, imports: true }, omit: { importHash: true } });
  const [offers, cashbackOffers] = await Promise.all([db.offer.findMany({ where: { sourceId: "egen" } }), db.cashbackOffer.findMany({ where: { sourceId: "egen" } })]);
  return new Response(JSON.stringify({ exporterad: new Date(), household, egnaErbjudanden: offers, egenCashback: cashbackOffers }, null, 2), {
    headers: { "content-type": "application/json; charset=utf-8", "content-disposition": 'attachment; filename="avtalsagenten-export.json"', "cache-control": "no-store" },
  });
}
