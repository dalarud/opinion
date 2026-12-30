import { PrismaD1 } from "@prisma/adapter-d1";
import { PrismaClient } from "@prisma/client";
import { nodeSql, type Sql } from "./sqlite";

/** Cloudflare sätter `sql` i worker.ts. På egen dator används en fil. */
const g = globalThis as unknown as { avtal?: { sql?: Sql }; prisma?: PrismaClient; prismaSql?: Sql };
const create = () => {
  const sql = g.avtal?.sql ?? g.prismaSql ?? nodeSql(process.env.DATABASE_FILE || "data/avtal.db");
  if (g.prisma && g.prismaSql === sql) return g.prisma;
  g.prismaSql = sql;
  return (g.prisma = new PrismaClient({ adapter: new PrismaD1(sql as never) }));
};
/** Öppnas vid första frågan, så att bygget inte kräver en databas. */
export const db = new Proxy({} as PrismaClient, {
  get(_, key) {
    const client = create();
    const value = Reflect.get(client, key);
    return typeof value === "function" ? value.bind(client) : value;
  },
});
/** SQLite saknar listor, så de sparas som JSON. */
export const strings = (x: unknown) => (Array.isArray(x) ? (x as string[]) : []);
