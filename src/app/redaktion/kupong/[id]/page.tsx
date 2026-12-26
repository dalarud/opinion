import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Id, Kryssruta } from "@/components/redaktion/Falt";
import { Formular } from "@/components/redaktion/Formular";
import { Redmeny } from "@/components/redaktion/Redmeny";
import { Sidhuvud } from "@/components/Sidhuvud";
import { hamtaDb } from "@/db";
import { nu } from "@/lib/miljo";
import { hamtaRedaktionskupong } from "@/lib/redaktion";
import { heltal, kravRedaktor } from "@/lib/redaktor";
import { klockslag, veckospann } from "@/lib/tid";
import { kastaKupong, publicera } from "../../actions";

export const metadata: Metadata = { title: "Kupong" };

export default async function Kupong({ params }: { params: Promise<{ id: string }> }) {
  await kravRedaktor();
  const id = heltal((await params).id);
  const k = id && (await hamtaRedaktionskupong(await hamtaDb(), id));
  if (!k) notFound();
  const utkast = k.status === "utkast";
  const last = nu() >= k.laser;
  const klara = k.rader.filter((r) => r.saknas.length === 0).length;
  const vill = k.rader.filter((r) => r.villFraga).length;
  return (
    <>
      <Sidhuvud rubrik={`Vecka ${k.vecka}`} fakta={`${veckospann(k.ar, k.vecka)} ${k.ar} · ${utkast ? `Utkast, ${klara} av 13 rader klara` : last ? `Publicerad, ${k.antalFacit} av 13 har facit` : "Publicerad och låst för ändringar"}`}>
        <p>Öppnar {klockslag(k.oppnar)} och låses {klockslag(k.laser)}.</p>
        <Link href={`/redaktion/kupong/${k.id}/forhandsvisning`}>Förhandsgranska</Link>
      </Sidhuvud>
      <Redmeny />
      <ol>
        {k.rader.map((r) => (
          <li key={r.id} className="rad">
            <div className="nummer"><span>{r.nummer}</span><span className="amne">{r.amne}</span></div>
            <div className="redpost redpost-rad">
              <Link href={`/redaktion/fraga/${r.id}`} className="fraga">{r.fraga || "Tom rad"}</Link>
              <p className="dampad">
                {utkast ? (r.saknas.length ? `Saknar ${r.saknas.join(", ")}` : "Klar")
                  : r.facit ? (r.facit.struken ? "Struken" : `Det blev: ${r.val.find((v) => v.val === r.facit!.ratt)?.text}`)
                    : last ? "Väntar på facit" : "Låst"}
              </p>
            </div>
          </li>
        ))}
      </ol>
      {utkast && (
        <section className="avsnitt">
          <h2>Publicera</h2>
          <p>När du publicerar låses alla frågor och facitregler. Det går inte att ångra. {nu() < k.oppnar ? `Kupongen öppnar av sig själv ${klockslag(k.oppnar)}.` : "Kupongen öppnar direkt."}</p>
          {(vill < 2 || vill > 4) && <p>Två till fyra rader brukar ha en vill-fråga. Nu har {vill} det.</p>}
          <Formular atgard={publicera} knapp="Publicera kupongen" bekrafta="Publicera? Frågorna och facitreglerna går inte att ändra sedan.">
            <Id id={k.id} />
            <Kryssruta namn="kontrollerat">Jag har kontrollerat källor och gränsvärden. Ingen fråga rör min arbetsgivare, privatpersoner eller någons död, sjukdom, brott eller privatliv.</Kryssruta>
          </Formular>
          <Formular atgard={kastaKupong} knapp="Ta bort utkastet" bekrafta="Ta bort hela utkastet?" tyst><Id id={k.id} /></Formular>
        </section>
      )}
    </>
  );
}
