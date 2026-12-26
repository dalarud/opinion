import type { Metadata } from "next";
import { desc, eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Loftesrad } from "@/components/Loftesrad";
import { Balansfalt, Id, Kryssruta, Lang, Lista, Text } from "@/components/redaktion/Falt";
import { Formular } from "@/components/redaktion/Formular";
import { Redmeny } from "@/components/redaktion/Redmeny";
import { Sidhuvud } from "@/components/Sidhuvud";
import { hamtaDb } from "@/db";
import { fragor, kuponger } from "@/db/schema";
import { hamtaLoften, STATUSTEXT } from "@/lib/loften";
import { nu } from "@/lib/miljo";
import { loftetSaknar } from "@/lib/redaktion";
import { heltal, kravRedaktor } from "@/lib/redaktor";
import { dagIDag } from "@/lib/tid";
import { avgorLoftet, kastaLofte, publiceraLoftet, sparaLoftet } from "../../actions";

export const metadata: Metadata = { title: "Löfte" };

export default async function Loftet({ params }: { params: Promise<{ id: string }> }) {
  await kravRedaktor();
  const { id } = await params;
  const db = await hamtaDb();
  const l = id === "nytt" ? null : (await hamtaLoften(db, true)).find((x) => x.id === heltal(id));
  if (l === undefined) notFound();
  const idag = dagIDag(nu());

  if (l?.publicering === "publicerad") {
    return (
      <>
        <Sidhuvud rubrik="Löfte" fakta="Publicerat. Ordalydelse, källa och kriterium är låsta" />
        <Redmeny />
        <ul><Loftesrad l={l} idag={idag} /></ul>
        <section className="avsnitt">
          <h2>Hur gick det?</h2>
          <Formular atgard={avgorLoftet} knapp="Spara">
            <Id id={l.id} />
            <Lista namn="status" etikett="Status" varde={l.status} val={Object.entries(STATUSTEXT)} smal />
            <Lang namn="motivering" etikett="Kort motivering" varde={l.motivering} rader={3} max={600} hjalp="Utgå från det låsta kriteriet, på samma sätt för alla partier." />
            <Text namn="avgjortKallaUrl" etikett="Länk till källan" typ="url" varde={l.avgjortKallaUrl} />
            <Lang namn="svar" etikett={`Svar från ${l.person}`} varde={l.svar} rader={3} max={1200} hjalp="Den som omnämns får lämna ett svar. Det visas vid löftet." />
            {l.status !== "vantar" && <Lang namn="skal" etikett="Varför ändras bedömningen?" rader={2} max={400} hjalp="Behövs bara om du ändrar status. Texten syns öppet med dagens datum." />}
          </Formular>
        </section>
      </>
    );
  }

  const fr = await db.select({ id: fragor.id, fraga: fragor.fraga, vecka: kuponger.vecka }).from(fragor)
    .innerJoin(kuponger, eq(kuponger.id, fragor.kupongId)).orderBy(desc(kuponger.oppnar), fragor.nummer).limit(130);
  const brister = l ? loftetSaknar(l) : [];
  return (
    <>
      <Sidhuvud rubrik={l ? "Löfte" : "Nytt löfte"} fakta="Utkast. Konkret, offentligt sagt, möjligt att avgöra och med källa" />
      <Redmeny />
      <section className="avsnitt" aria-label="Löftet">
        <Formular atgard={sparaLoftet} knapp="Spara utkast">
          {l && <Id id={l.id} />}
          <div className="redrad">
            <Text namn="person" etikett="Person" varde={l?.person} max={100} smal />
            <Text namn="roll" etikett="Roll" varde={l?.roll} max={100} smal />
          </div>
          <Balansfalt amne={l?.amne} parti={l?.parti} sida={l?.sida} />
          <Lang namn="lofte" etikett="Löftet" varde={l?.lofte} rader={3} max={400} hjalp="Utan citattecken. De läggs till om det är ett citat." />
          <Kryssruta namn="arCitat" ikryssad={l?.arCitat}>Ordagrant citat, kontrollerat i originalkällan</Kryssruta>
          <div className="redrad">
            <Text namn="datum" etikett="Sagt den" typ="date" varde={l?.datum ?? idag} smal />
            <Text namn="kalla" etikett="Källa" varde={l?.kalla} max={120} smal />
            <Text namn="kallaUrl" etikett="Länk till källan" typ="url" varde={l?.kallaUrl} smal />
          </div>
          <Lang namn="kriterium" etikett="Räknas som infriat" varde={l?.kriterium} rader={3} max={400} hjalp="Låses vid publicering. Ska gå att avgöra med ett offentligt facit." />
          <Text namn="senast" etikett="Avgörs senast" typ="date" varde={l?.senast ?? ""} smal />
          <Lista namn="fragaId" etikett="Hör ihop med en fråga" varde={l?.fragaId ? String(l.fragaId) : ""} tomt="Ingen" val={fr.filter((f) => f.fraga).map((f) => [String(f.id), `v. ${f.vecka}: ${f.fraga}`] as const)} />
          <Lang namn="anteckning" etikett="Egen anteckning" varde={l?.anteckning} rader={3} max={1000} hjalp="Syns aldrig på den publika sajten." />
        </Formular>
      </section>
      {l && (
        <section className="avsnitt">
          <h2>Publicera</h2>
          {brister.length > 0 ? <p>Saknar {brister.join(", ")}.</p> : (
            <Formular atgard={publiceraLoftet} knapp="Publicera löftet" bekrafta="Publicera? Ordalydelse, källa och kriterium går inte att ändra sedan.">
              <Id id={l.id} />
              <Kryssruta namn="kontrollerat">Jag har läst originalkällan och skulle ställa samma krav på vilket parti som helst.</Kryssruta>
              <p className="fin">Det som publiceras är det du senast sparade.</p>
            </Formular>
          )}
          <Formular atgard={kastaLofte} knapp="Ta bort utkastet" bekrafta="Ta bort löftet?" tyst><Id id={l.id} /></Formular>
        </section>
      )}
      <p className="tomt"><Link href="/redaktion/loften">Alla löften</Link></p>
    </>
  );
}
