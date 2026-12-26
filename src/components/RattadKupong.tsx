import Link from "next/link";
import type { Kupongvy } from "@/lib/kupong";
import { omdome, tillMonster } from "@/lib/rattning";
import { Antalstext, Testmarke } from "./Ark";
import { Dela } from "./Dela";
import { Betyg } from "./Penna";
import { Sidhuvud } from "./Sidhuvud";
import { Rattning } from "./Rattning";
import { Kortrader, Resultatrader } from "./Resultatrader";

type Props = { kupong: Kupongvy; exempel: boolean; miniatyr?: boolean };

export function RattadKupong({ kupong, exempel, miniatyr = false }: Props) {
  const { poang, folketsPoang } = kupong;
  const folketVann = poang && folketsPoang && folketsPoang.ratt > poang.ratt;
  const nyckel = `${kupong.ar}-${kupong.vecka}`;
  const res = kupong.rader.map((r) => kupong.resultat[r.id]!);
  const dela = poang && {
    text: `Folkfacit v. ${kupong.vecka}: ${poang.ratt} av ${poang.av}.${folketsPoang ? ` Folket fick ${folketsPoang.ratt}.` : ""}`,
    vag: `/kupong/${nyckel}?r=${tillMonster(res.map((r) => r.mitt), res.map((r) => r.facit!))}`,
  };
  return (
    <section className={miniatyr ? "liten" : "rattad"} aria-label={`Rättad kupong vecka ${kupong.vecka}`}>
      <Rattning
        id={String(kupong.id)} antalRader={kupong.rader.length}
        fot={<>
          {kupong.deltagare !== null && <Antalstext antal={kupong.deltagare} testdata={kupong.testdata} />}
          {!miniatyr && dela && <div className="flex flex-wrap items-center gap-3"><Dela etikett="Dela resultatet" {...dela} /></div>}
          {miniatyr && <Link href={`/kupong/${nyckel}`}>Se hela rättningen</Link>}
        </>}
      >
        <Sidhuvud
          rubrik={miniatyr ? "Så blev förra veckan" : "Så blev det"} niva={miniatyr ? "h2" : "h1"} ordning={kupong.rader.length}
          fakta={<>Vecka {kupong.vecka}, {kupong.spann}{folketsPoang && <span className="facit-vantar"> · Folket fick {folketsPoang.ratt} av {folketsPoang.av}</span>}</>}
          betyg={poang && <Betyg {...poang} />}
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
