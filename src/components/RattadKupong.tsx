import Link from "next/link";
import type { CSSProperties } from "react";
import type { Kupongvy } from "@/lib/kupong";
import { omdome } from "@/lib/rattning";
import { Antalstext, Testmarke } from "./Ark";
import { Provbetyg } from "./Penna";
import { Rattning } from "./Rattning";
import { Miniatyrrader, Resultatrader } from "./Resultatrader";

type Props = { kupong: Kupongvy; exempel: boolean; miniatyr?: boolean };

export function RattadKupong({ kupong, exempel, miniatyr = false }: Props) {
  const { poang, folketsPoang } = kupong;
  const Rubrik = miniatyr ? "h2" : "h1";
  return (
    <section className={miniatyr ? "ark ark-litet" : "ark"} aria-label={`Rättad kupong vecka ${kupong.vecka}`}>
      <Rattning
        id={String(kupong.id)} antalRader={kupong.rader.length}
        fot={<>
          {kupong.deltagare !== null && <Antalstext antal={kupong.deltagare} />}
          {miniatyr && <Link href={`/kupong/${kupong.ar}-${kupong.vecka}`}>Se hela rättningen</Link>}
        </>}
      >
        <header className="arkhuvud" style={{ "--i": kupong.rader.length } as CSSProperties}>
          <div>
            <Rubrik className="arkrubrik">Vecka {kupong.vecka}</Rubrik>
            <p className="dampad"><span className="siffror">{kupong.spann}</span>{kupong.testdata && <Testmarke />}</p>
          </div>
          {poang && <Provbetyg {...poang} />}
          {poang && (
            <p className="omdome facit-vantar">
              <span className="sr-only">{poang.ratt} av {poang.av}. </span>
              {omdome(poang)}
              {folketsPoang && <span className="dampad"> Folket fick {folketsPoang.ratt}. Du fick {poang.ratt}.</span>}
            </p>
          )}
          {!poang && folketsPoang && <p className="omdome">Folket fick {folketsPoang.ratt} av {folketsPoang.av}. Du var inte med.</p>}
          {exempel && !miniatyr && <p className="fin w-full">Både frågorna, utfallen och kryssen är påhittade.</p>}
        </header>
        {miniatyr ? <Miniatyrrader kupong={kupong} /> : <Resultatrader kupong={kupong} />}
      </Rattning>
    </section>
  );
}
