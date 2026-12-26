import Link from "next/link";
import { Antalstext, Testmarke } from "@/components/Ark";
import { OppenKupong } from "@/components/OppenKupong";
import { Sidhuvud } from "@/components/Sidhuvud";
import { RattadKupong } from "@/components/RattadKupong";
import { Resultatrader } from "@/components/Resultatrader";
import { Utmana } from "@/components/Utmana";
import { Villsvar } from "@/components/Villsvar";
import { InteAn } from "@/components/InteAn";
import { hamtaKuponger } from "@/lib/hamta";

export default async function Start() {
  const [nuvarande, forra] = await hamtaKuponger(2);
  if (!nuvarande) return <InteAn rubrik="Ingen kupong just nu"><p>Nästa kupong öppnar torsdag 12.00.</p></InteAn>;
  const { vy, exempel } = nuvarande;
  const spelas = vy.oppen && !vy.inlamnad;

  return (
    <div className="uppslag">
      <div className="spalt">
        {vy.rattad ? (
          <RattadKupong kupong={vy} exempel={exempel} />
        ) : (
          <section aria-label={`Kupong vecka ${vy.vecka}`}>
            <Sidhuvud
              rubrik={spelas ? "Blir det som de säger?" : vy.inlamnad ? "Inlämnat" : "Låst"}
              falt={[
                { etikett: `Vecka ${vy.vecka}`, varde: vy.spann },
                ...(spelas ? [{ etikett: "Låses", varde: "måndag 08.00" }] : [{ etikett: "Deltagare", varde: vy.deltagare?.toLocaleString("sv-SE") }]),
                { etikett: "Allt facit", varde: "söndag 20.00" },
              ]}
            >
              {spelas && <p className="ingress-lang">Makthavare lovar och myndigheter planerar. Tippa vad som händer nästa vecka och följ upp vad som stämde.</p>}
              {spelas && <p className="font-medium">Tretton rader. Kryssa det du tror.{vy.utkast && <> <Testmarke>Utkast</Testmarke></>}</p>}
              {!spelas && !vy.inlamnad && <p>Nästa kupong öppnar torsdag 12.00.</p>}
              {vy.inlamnad && (
                <>
                  <p className="sr-only">Inlämnat. Facit kommer under veckan.</p>
                  <div className="flex flex-wrap items-center gap-3">
                    <Utmana vecka={vy.vecka} />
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
