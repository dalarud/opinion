import type { Config } from "@netlify/functions";
import { runSync } from "../../src/lib/sync";

/** Varje timme: hämtar det som är äldre än 20 timmar. Schemalagda funktioner får köra i 30 sekunder. */
export default async () => {
  await runSync({ budgetMs: 12_000 });
};
export const config: Config = { schedule: "20 * * * *" };
