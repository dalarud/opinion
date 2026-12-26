import type { Metadata } from "next";
import { asc, eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Balansfalt, Id, Lang, Lista, Text } from "@/components/redaktion/Falt";
import { Formular } from "@/components/redaktion/Formular";
import { Redmeny } from "@/components/redaktion/Redmeny";
import { Sidhuvud } from "@/components/Sidhuvud";
import { hamtaDb } from "@/db";
import { fragor, rattelser, uppfoljningar } from "@/db/schema";
import { nu, testlage } from "@/lib/miljo";
import { hamtaRedaktionskupong } from "@/lib/redaktion";
import { heltal, kravRedaktor } from "@/lib/redaktor";
import { dagIDag, klockslag, langtDatum } from "@/lib/tid";
import { kastaUppfoljning, nyUppfoljning, sparaFacit, sparaRad } from "../../actions";

export const metadata: Metadata = { title: "Fråga" };

export default async function Fraga({ params }: { params: Promise<{ id: string }> }) {
  await kravRedaktor();
  const db = await hamtaDb();
  const id = heltal((await params).id);
  const [f] = id ? await db.select({ kupongId: fragor.kupongId }).from(fragor).where(eq(fragor.id, id)) : [];
  const k = f && (await hamtaRedaktionskupong(db, f.kupongId));
  const r = k?.rader.find((x) => x.id === id);
  if (!k || !r) notFound();
  const utkast = k.status === "utkast";
  const last = nu() >= k.laser;
  const text = (v: string) => r.val.find((x) => x.val === v)?.text ?? "";
  const nasta = k.rader.find((x) => x.nummer === r.nummer + 1);
  const senare = await db.select().from(uppfoljningar).where(eq(uppfoljningar.fragaId, r.id)).orderBy(asc(uppfoljningar.datum));
  const ratt = await db.select().from(rattelser).where(eq(rattelser.fragaId, r.id)).orderBy(asc(rattelser.id));

  return (
    <>
      <Sidhuvud rubrik={utkast ? `Rad ${r.nummer}` : r.fraga} fakta={<><Link href={`/redaktion/kupong/${k.id}`}>Vecka {k.vecka} {k.ar}</Link>{!utkast && `, rad ${r.nummer}`} {utkast && nasta && <>· <Link href={`/redaktion/fraga/${nasta.id}`}>Nästa rad</Link></>}</>} />
      <Redmeny />
      {utkast ? (
        <section className="avsnitt" aria-label="Frågan">
          <Formular key={r.id} atgard={sparaRad} knapp="Spara rad">
            <Id id={r.id} />
            <Lang namn="fraga" etikett="Fråga" varde={r.fraga} rader={2} max={200} hjalp="Neutral och begriplig utan förkunskaper. Ska gå att avgöra senast söndag." />
            <Lang namn="forklaring" etikett="Förklaring, om ett ord är svårt" varde={r.forklaring} rader={2} max={400} />
            <div className="redrad">
              <Text namn="val-1" etikett="Svar 1" varde={text("1")} max={60} smal />
              <Text namn="val-X" etikett="Svar X, får vara tomt" varde={text("X")} max={60} smal />
              <Text namn="val-2" etikett="Svar 2" varde={text("2")} max={60} smal />
            </div>
            <Lang namn="facitregel" etikett="Facitregel" varde={r.facitregel} rader={4} max={1000} hjalp="Exakt vad som avgör varje svar, med gränsvärden. Låses när kupongen publiceras." />
            <div className="redrad">
              <Text namn="kalla" etikett="Källa" varde={r.kalla} max={120} smal />
              <Text namn="kallaUrl" etikett="Länk till källan" typ="url" varde={r.kallaUrl} smal />
              <Text namn="avgors" etikett="Avgörs senast" typ="date" varde={dagIDag(r.avgors)} smal />
            </div>
            <Balansfalt amne={r.amne} parti={r.parti} sida={r.sida} />
            <Lang namn="villFraga" etikett="Vill-fråga, frivillig" varde={r.villFraga} rader={2} max={200} hjalp="Ska gå att svara både ja och nej på utan att det låter dumt. Fråga aldrig om partisympati." />
            <Lista namn="villBlirAv" etikett="Det man vill blir av om svaret är" varde={r.villBlirAv} tomt="Ingen vill-fråga" val={[["1", "1"], ["X", "X"], ["2", "2"]]} smal />
          </Formular>
        </section>
      ) : (
        <section className="avsnitt">
          <h2>Låst regel</h2>
          <p className="brodtext">{r.facitregel}</p>
          <p className="fin">Källa: {r.kallaUrl ? <a href={r.kallaUrl} rel="noopener">{r.kalla}</a> : r.kalla}. Avgörs senast {langtDatum(dagIDag(r.avgors))}.</p>
        </section>
      )}
      {(!utkast || (testlage() && last)) && (
        <section className="avsnitt">
          <h2>Facit</h2>
          {last ? (
            <Formular atgard={sparaFacit} knapp={r.facit ? "Spara ändringen" : "Sätt facit"}>
              <Id id={r.id} />
              <Lista namn="ratt" etikett="Det blev" varde={r.facit ? (r.facit.ratt ?? "struken") : ""} tomt={r.facit ? undefined : "Välj"} val={[...r.val.map((v) => [v.val, `${v.val}: ${v.text}`] as const), ["struken", "Struken, det gick inte att avgöra"]]} />
              <Lang namn="vadHande" etikett="Vad som hände" varde={r.facit?.vadHande} rader={4} max={1200} hjalp="Två till fyra meningar på enkel svenska." />
              <Text namn="kallaUrl" etikett="Länk till källan" typ="url" varde={r.facit?.kallaUrl} />
              {r.facit && <Lang namn="skal" etikett="Varför ändras svaret?" rader={2} max={400} hjalp="Behövs bara om du ändrar vad det blev. Texten syns öppet med dagens datum, och allas poäng räknas om." />}
            </Formular>
          ) : <p>Facit går att sätta när kupongen har låsts, {klockslag(k.laser)}.</p>}
          {ratt.map((x) => <p key={x.id} className="fin">Rättat {langtDatum(x.datum)}. {x.text}</p>)}
          {r.facit && <Link href={`/fraga/${r.slug}`}>Se frågans sida</Link>}
        </section>
      )}
      {r.facit && (
        <section className="avsnitt">
          <h2>Senare</h2>
          {senare.map((u) => (
            <div key={u.id}>
              <p className="fin">{langtDatum(u.datum)}</p><p>{u.text}</p>
              <Formular atgard={kastaUppfoljning} knapp="Ta bort" bekrafta="Ta bort uppföljningen?" tyst><Id id={u.id} /></Formular>
            </div>
          ))}
          <Formular key={senare.length} atgard={nyUppfoljning} knapp="Lägg till uppföljning">
            <Id id={r.id} />
            <Text namn="datum" etikett="Datum" typ="date" varde={dagIDag(nu())} smal />
            <Lang namn="text" etikett="Vad har hänt sedan dess?" rader={3} max={1000} />
            <Text namn="kallaUrl" etikett="Länk till källan" typ="url" />
          </Formular>
        </section>
      )}
    </>
  );
}
