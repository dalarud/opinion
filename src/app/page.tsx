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
          <RattadKupong kupong={vy} exempel={exempel} />
        ) : (
          <section className="ark" aria-label={`Kupong vecka ${vy.vecka}`}>
            <header className="arkhuvud">
              <div>
                <h1 className="arkrubrik">Vecka {vy.vecka}</h1>
                <p className="dampad"><span className="siffror">{vy.spann}</span>{(vy.utkast || vy.testdata) && <Testmarke>{spelas ? "Utkast" : "Testdata"}</Testmarke>}</p>
              </div>
              {spelas && <p className="w-full">Tretton rader. Kryssa det du tror. <span className="siffror whitespace-nowrap">Låses måndag 08.00</span></p>}
              {vy.inlamnad && (
                <>
                  <p className="w-full">Inlämnat. Facit kommer under veckan.</p>
                  <div className="flex w-full flex-wrap items-center gap-3">
                    <Utmana vecka={vy.vecka} />
                    <a href="#vill" className="knapp knapp-tom">Se vad folk vill</a>
                  </div>
                </>
              )}
              {!vy.oppen && !vy.inlamnad && <p className="w-full">Låst. Nästa kupong öppnar torsdag 12.00.</p>}
            </header>
            {spelas ? <OppenKupong kupong={vy} /> : <Resultatrader kupong={vy} />}
            {!spelas && vy.deltagare !== null && <div className="arkfot"><Antalstext antal={vy.deltagare} /></div>}
          </section>
        )}
        {!spelas && <Villsvar kupong={vy} />}
        {forra?.vy.rattad && (
          <p className="forra-lank"><Link href={`/kupong/${forra.vy.ar}-${forra.vy.vecka}`}>Vecka {forra.vy.vecka} är rättad. Se hur det gick</Link></p>
        )}
      </div>
      {forra?.vy.rattad && (
        <aside className="hidden min-w-0 lg:block" aria-label="Förra veckan">
          <RattadKupong kupong={forra.vy} exempel={forra.exempel} miniatyr />
        </aside>
      )}
    </div>
  );
}
