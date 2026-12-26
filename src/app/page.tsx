import Link from "next/link";
import { Antalstext, Testmarke } from "@/components/Ark";
import { Dela } from "@/components/Dela";
import { Loftesrad } from "@/components/Loftesrad";
import { OppenKupong } from "@/components/OppenKupong";
import { Sidhuvud } from "@/components/Sidhuvud";
import { RattadKupong } from "@/components/RattadKupong";
import { Resultatrader } from "@/components/Resultatrader";
import { Villsvar } from "@/components/Villsvar";
import { InteAn } from "@/components/InteAn";
import { hamtaDb } from "@/db";
import { hamtaKuponger } from "@/lib/hamta";
import { hamtaLoften } from "@/lib/loften";
import { nu, testlage } from "@/lib/miljo";
import { dagIDag } from "@/lib/tid";

export default async function Start() {
  const [nuvarande, forra] = await hamtaKuponger(2);
  if (!nuvarande) return <InteAn rubrik="Ingen kupong just nu"><p>Nästa kupong öppnar torsdag 12.00.</p></InteAn>;
  const { vy, exempel } = nuvarande;
  const spelas = vy.oppen && !vy.inlamnad;

  const nasta = (await hamtaLoften(await hamtaDb(), testlage())).filter((l) => l.status === "vantar").slice(0, 3);

  return (
    <div className="uppslag">
      <div className="spalt">
        {vy.rattad ? (
          <RattadKupong kupong={vy} exempel={exempel} />
        ) : (
          <section aria-label={`Kupong vecka ${vy.vecka}`}>
            <Sidhuvud
              rubrik={spelas ? "Blir det som de säger?" : vy.inlamnad ? "Inlämnat" : "Låst"}
              fakta={`Vecka ${vy.vecka}, ${vy.spann} · ${spelas ? "Låses\u00a0måndag\u00a008.00" : "Allt\u00a0facit\u00a0söndag\u00a020.00"}`}
            >
              {spelas && <p className="ingress-lang">Makthavare lovar och myndigheter planerar. Tippa vad som händer nästa vecka och följ upp vad som stämde.</p>}
              {spelas && <p className="font-medium">Tretton rader. Kryssa det du tror.{vy.utkast && <> <Testmarke>Utkast</Testmarke></>}</p>}
              {!spelas && !vy.inlamnad && <p>Nästa kupong öppnar torsdag 12.00.</p>}
              {vy.inlamnad && (
                <>
                  <p className="sr-only">Inlämnat. Facit kommer under veckan.</p>
                  <div className="flex flex-wrap items-center gap-3">
                    <Dela etikett="Utmana någon" text={`Jag har lämnat in Folkfacit v. ${vy.vecka}. Vad tror du?`} />
                    <a href="#vill" className="knapp knapp-tom">Se vad folk vill</a>
                  </div>
                </>
              )}
              {!spelas && vy.deltagare !== null && <Antalstext antal={vy.deltagare} testdata={vy.testdata} />}
            </Sidhuvud>
            {spelas ? <OppenKupong kupong={vy} /> : <Resultatrader kupong={vy} />}
          </section>
        )}
        {!spelas && <Villsvar kupong={vy} />}
        {nasta.length > 0 && (
          <section aria-labelledby="snart">
            <h2 id="snart" className="mellanrubrik">Löften som väntar på facit</h2>
            <ul>{nasta.map((l) => <Loftesrad key={l.id} l={l} idag={dagIDag(nu())} niva="h3" />)}</ul>
            <p className="forra-lank"><Link href="/loften">Se alla löften</Link></p>
          </section>
        )}
        {forra?.vy.rattad && (
          <p className="forra-lank"><Link href={`/kupong/${forra.vy.ar}-${forra.vy.vecka}`}>Vecka {forra.vy.vecka} är rättad. Se hur det gick</Link></p>
        )}
      </div>
      {forra?.vy.rattad && (
        <aside className="sidospalt" aria-label="Förra veckan">
          <RattadKupong kupong={forra.vy} exempel={forra.exempel} miniatyr />
        </aside>
      )}
    </div>
  );
}
