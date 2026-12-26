import Link from "next/link";
import { Antalstext, Testmarke } from "@/components/Ark";
import { OppenKupong } from "@/components/OppenKupong";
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
    <div className={forra ? "uppslag" : "mx-auto max-w-[680px]"}>
      <div className="min-w-0">
        {vy.rattad ? (
          <RattadKupong kupong={vy} exempel={exempel} rubrik="h1" />
        ) : (
          <section className="ark" aria-label={`Kupong vecka ${vy.vecka}`}>
            <header className="arkhuvud">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                <h1 className="arkrubrik">Vecka {vy.vecka}&nbsp;· <span className="whitespace-nowrap">{vy.spann}</span></h1>
                {!vy.inlamnad && <p className="siffra">{vy.oppen ? "Låses måndag 08.00" : "Låst"}</p>}
              </div>
              {spelas && <p className="dampad">Tretton rader. Kryssa det du tror.{vy.utkast && <> <Testmarke>Utkast</Testmarke></>}</p>}
              {spelas && forra?.vy.rattad && (
                <p className="lg:hidden"><Link href={`/kupong/${forra.vy.ar}-${forra.vy.vecka}`}>Vecka {forra.vy.vecka} är rättad. Se hur det gick</Link></p>
              )}
              {vy.inlamnad && (
                <>
                  <p className="mt-1">Inlämnat. Facit kommer under veckan.</p>
                  <div className="my-3 flex flex-wrap gap-3">
                    <Utmana vecka={vy.vecka} />
                    <a href="#vill" className="knapp knapp-tom">Se vad folk vill</a>
                  </div>
                </>
              )}
              {!vy.oppen && !vy.inlamnad && <p className="dampad">Nästa kupong öppnar torsdag 12.00.</p>}
              {!spelas && vy.deltagare !== null && <Antalstext antal={vy.deltagare} testdata={vy.testdata} />}
            </header>
            {spelas ? <OppenKupong kupong={vy} /> : <Resultatrader kupong={vy} />}
          </section>
        )}
        {!spelas && <Villsvar kupong={vy} />}
      </div>
      {forra?.vy.rattad && (
        <aside className="hidden min-w-0 lg:block" aria-label="Förra veckan">
          <RattadKupong kupong={forra.vy} exempel={forra.exempel} tat rubrik="h2" />
        </aside>
      )}
    </div>
  );
}
