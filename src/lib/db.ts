import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";

const g = globalThis as unknown as { prisma?: PrismaClient };
/** NETLIFY_DB_URL sätts av Netlify. I Docker och lokalt används DATABASE_URL. */
const create = () => {
  const connectionString = process.env.DATABASE_URL ?? process.env.NETLIFY_DB_URL;
  if (!connectionString) throw new Error("Databasen är inte inställd. Sätt DATABASE_URL.");
  return new PrismaClient({ adapter: new PrismaPg({ connectionString, max: 5 }) });
};
/** Skapas vid första frågan, så att bygget inte kräver en databas. */
export const db = new Proxy({} as PrismaClient, {
  get(_, key) {
    const client = (g.prisma ??= create());
    const value = Reflect.get(client, key);
    return typeof value === "function" ? value.bind(client) : value;
  },
});
