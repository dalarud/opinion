import "server-only";
import { hamtaDb } from "@/db";
import { EXEMPELSPELARE } from "@/db/exempeldata";
import type { kuponger } from "@/db/schema";
import { byggKupongvy, harLamnatIn, synligaKuponger, type Kupongvy } from "./kupong";
import { nu, testlage } from "./miljo";
import { deltagarId } from "./session";

export type Hamtad = { vy: Kupongvy; exempel: boolean };

async function bygg(k: typeof kuponger.$inferSelect): Promise<Hamtad> {
  const db = await hamtaDb();
  const id = await deltagarId();
  // I testläge visas en påhittad spelares kryss på låsta kuponger man inte själv lämnat in.
  const exempel = testlage() && nu() >= k.laser && !(id && (await harLamnatIn(db, k.id, id)));
  return { vy: await byggKupongvy(db, k, exempel ? EXEMPELSPELARE : id, nu()), exempel };
}

export async function hamtaKuponger(antal?: number): Promise<Hamtad[]> {
  const lista = await synligaKuponger(await hamtaDb(), nu(), testlage());
  return Promise.all(lista.slice(0, antal).map(bygg));
}

export async function hamtaKupong(ar: number, vecka: number): Promise<Hamtad | null> {
  const lista = await synligaKuponger(await hamtaDb(), nu(), testlage());
  const k = lista.find((x) => x.ar === ar && x.vecka === vecka);
  return k ? bygg(k) : null;
}
