import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { hamtaDb } from "@/db";
import { raderaDeltagare } from "@/lib/inlamning";
import { deltagarId, franEgenSajt, KAKA } from "@/lib/session";

/**
 * Ger besökaren ett slumpat id innan inlämningen skickas. Då kan ett nytt försök
 * efter ett nätavbrott kännas igen, i stället för att räknas som en ny person.
 */
export async function POST(req: Request) {
  if (!franEgenSajt(req)) return new Response(null, { status: 403 });
  if (!(await deltagarId())) {
    (await cookies()).set(KAKA, randomUUID(), {
      httpOnly: true, sameSite: "lax", secure: Boolean(process.env.DATABASE_URL), path: "/", maxAge: 60 * 60 * 24 * 365,
    });
  }
  return new Response(null, { status: 204 });
}

export async function DELETE(req: Request) {
  if (!franEgenSajt(req)) return new Response(null, { status: 403 });
  const id = await deltagarId();
  if (id) await raderaDeltagare(await hamtaDb(), id);
  (await cookies()).delete(KAKA);
  return new Response(null, { status: 204 });
}
