import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as schema from "./schema";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

/** Postgres i en mapp på datorn, eller i minnet om ingen mapp anges. */
export async function oppnaLokal(mapp?: string): Promise<Db> {
  const db = drizzle(new PGlite(mapp), { schema });
  await migrate(db, { migrationsFolder: "drizzle" });
  return db;
}
