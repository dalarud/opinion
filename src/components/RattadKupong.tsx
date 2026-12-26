import Link from "next/link";
import type { Kupongvy } from "@/lib/kupong";
import { omdome } from "@/lib/rattning";
import { Antalstext, Testmarke } from "./Ark";
import { Provbetyg } from "./Penna";
import { Sidhuvud } from "./Sidhuvud";
import { Rattning } from "./Rattning";
import { Kortrader, Resultatrader } from "./Resultatrader";

type Props = { kupong: Kupongvy; exempel: boolean; miniatyr?: boolean };

export function RattadKupong({ kupong, exempel, miniatyr = false }: Props) {
  const { poang, folketsPoang } = kupong;
  const folketVann = poang && folketsPoang && folketsPoang.ratt > poang.ratt;
  return (
    <section className={miniatyr ? "liten" : "rattad"} aria-label={`Rättad kupong vecka ${kupong.vecka}`}>
      <Rattning
        id={String(kupong.id)} antalRader={kupong.rader.length}
        fot={<>
          {kupong.deltagare !== null && <Antalstext antal={kupong.deltagare} testdata={kupong.testdata} />}
          {miniatyr && <Link href={`/kupong/${kupong.ar}-${kupong.vecka}`}>Se hela rättningen</Link>}
        </>}
      >
        <Sidhuvud
          rubrik={miniatyr ? "Så blev förra veckan" : "Så blev det"} niva={miniatyr ? "h2" : "h1"} ordning={kupong.rader.length}
          falt={[
            { etikett: `Vecka ${kupong.vecka}`, varde: kupong.spann },
            ...(folketsPoang ? [{ etikett: "Folket", varde: `${folketsPoang.ratt} av ${folketsPoang.av}`, doljs: true }] : []),
          ]}
          betyg={poang && <Provbetyg {...poang} />}
        >
          {miniatyr && <p className="fin">Det gula visar hur många som trodde rätt. {kupong.testdata && <Testmarke />}</p>}
          {!miniatyr && (poang ? (
            <p className="facit-vantar">
              <span className="sr-only">Du fick {poang.ratt} av {poang.av}. </span>
              {omdome(poang)}
              {folketVann && ` Folket fick ${folketsPoang.ratt}. Du fick ${poang.ratt}.`}
            </p>
          ) : <p>Du var inte med den här veckan.</p>)}
          {exempel && !miniatyr && <p className="fin">Frågorna, utfallen och kryssen är påhittade. <Testmarke /></p>}
        </Sidhuvud>
        {miniatyr ? <Kortrader kupong={kupong} /> : <Resultatrader kupong={kupong} />}
      </Rattning>
    </section>
  );
}
