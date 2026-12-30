// Hämtar alla priser nu: npm run sync
import { db } from "../src/lib/db";
import { runSync } from "../src/lib/sync";
import { SOURCES } from "../src/sources";
async function main() {
  await runSync();
  for (const r of (await db.syncRun.findMany({ orderBy: { startedAt: "desc" }, take: SOURCES.length + 1 })).reverse())
    console.log(r.ok ? "OK " : "FEL", r.sourceId, r.count, r.message);
}
main().finally(() => db.$disconnect());
