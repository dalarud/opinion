import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { OppenKupong } from "@/components/OppenKupong";
import { Sidhuvud } from "@/components/Sidhuvud";
import { hamtaDb } from "@/db";
import { kuponger } from "@/db/schema";
import { byggKupongvy } from "@/lib/kupong";
import { nu } from "@/lib/miljo";
import { heltal, kravRedaktor } from "@/lib/redaktor";

export const metadata: Metadata = { title: "Förhandsvisning" };

export default async function Forhandsvisning({ params }: { params: Promise<{ id: string }> }) {
  await kravRedaktor();
  const id = heltal((await params).id);
  const db = await hamtaDb();
  const [k] = id ? await db.select().from(kuponger).where(eq(kuponger.id, id)) : [];
  if (!k) notFound();
  const vy = await byggKupongvy(db, k, null, nu());
  return (
    <>
      <Sidhuvud rubrik="Blir det som de säger?" fakta={`Vecka ${vy.vecka}, ${vy.spann} · Låses måndag 08.00`}>
        <p className="font-medium">Förhandsvisning. Så här ser deltagarna kupongen, men den går inte att lämna in härifrån.</p>
        <Link href={`/redaktion/kupong/${k.id}`}>Tillbaka till redaktionen</Link>
      </Sidhuvud>
      <OppenKupong kupong={vy} forhandsvisning />
    </>
  );
}
