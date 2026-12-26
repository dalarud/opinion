import { count, desc, eq } from "drizzle-orm";
import Link from "next/link";
import { Text } from "@/components/redaktion/Falt";
import { Formular } from "@/components/redaktion/Formular";
import { Redmeny } from "@/components/redaktion/Redmeny";
import { Sidhuvud } from "@/components/Sidhuvud";
import { hamtaDb } from "@/db";
import { facit, fragor, kuponger } from "@/db/schema";
import { nu } from "@/lib/miljo";
import { kravRedaktor } from "@/lib/redaktor";
import { klockslag, nastaVecka, veckospann } from "@/lib/tid";
import { nyKupong } from "./actions";

export default async function Redaktion() {
  await kravRedaktor();
  const db = await hamtaDb();
  const t = nu();
  const lista = await db.select().from(kuponger).orderBy(desc(kuponger.oppnar)).limit(60);
  const rattade = new Map((await db.select({ id: fragor.kupongId, n: count() }).from(facit).innerJoin(fragor, eq(fragor.id, facit.fragaId)).groupBy(fragor.kupongId)).map((r) => [r.id, r.n]));
  const forslag = nastaVecka(t, lista);
  const lage = (k: (typeof lista)[number]) => {
    if (k.status === "utkast") return t >= k.laser ? "Utkast. Veckan har passerat" : `Utkast. ${t >= k.oppnar ? "Skulle ha öppnat" : "Ska öppna"} ${klockslag(k.oppnar)}`;
    if (t < k.oppnar) return `Publicerad. Öppnar ${klockslag(k.oppnar)}`;
    if (t < k.laser) return `Öppen. Låses ${klockslag(k.laser)}`;
    const n = rattade.get(k.id) ?? 0;
    return n < 13 ? `Väntar på facit. ${n} av 13 rättade` : "Rättad";
  };
  return (
    <>
      <Sidhuvud rubrik="Redaktionen" fakta="Inget syns på sajten förrän du publicerar det" />
      <Redmeny har="/redaktion" />
      <ul>
        {lista.map((k) => (
          <li key={k.id} className="redpost">
            <Link href={`/redaktion/kupong/${k.id}`} className="fraga">Vecka {k.vecka}, {veckospann(k.ar, k.vecka)} {k.ar}</Link>
            <p className="dampad">{lage(k)}</p>
          </li>
        ))}
      </ul>
      <section className="avsnitt">
        <h2>Ny kupong</h2>
        <Formular atgard={nyKupong} knapp="Skapa utkast">
          <div className="redrad">
            <Text namn="vecka" etikett="Vecka" typ="number" varde={String(forslag.vecka)} smal />
            <Text namn="ar" etikett="År" typ="number" varde={String(forslag.ar)} smal />
          </div>
        </Formular>
      </section>
    </>
  );
}
