import "server-only";
import { mkdirSync } from "node:fs";
import { testlage } from "@/lib/miljo";
import { oppnaLokal, type Db } from "./lokal";
import { laggInExempeldata } from "./exempeldata";
import * as schema from "./schema";

async function oppna(): Promise<Db> {
  if (process.env.DATABASE_URL) {
    const { drizzle } = await import("drizzle-orm/node-postgres");
    // Ingen logger: frågornas värden (inlämningar) får aldrig hamna i en logg.
    return drizzle(process.env.DATABASE_URL, { schema });
  }
  if (!testlage()) throw new Error("DATABASE_URL saknas. Sätt den, eller TESTLAGE=1 för att prova lokalt.");
  mkdirSync(".data", { recursive: true });
  const db = await oppnaLokal(".data/folkfacit");
  await laggInExempeldata(db);
  return db;
}

const global_ = globalThis as unknown as { folkfacitDb?: Promise<Db> };

/** En enda anslutning per process, även när koden laddas om under utveckling. */
export function hamtaDb(): Promise<Db> {
  global_.folkfacitDb ??= oppna().catch((fel) => {
    global_.folkfacitDb = undefined;
    throw fel;
  });
  return global_.folkfacitDb;
}
