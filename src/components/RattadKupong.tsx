import type { CSSProperties } from "react";
import type { Kupongvy } from "@/lib/kupong";
import { omdome } from "@/lib/rattning";
import { Antalstext, Testmarke } from "./Ark";
import { Provbetyg } from "./Penna";
import { Rattning } from "./Rattning";
import { Resultatrader } from "./Resultatrader";

type Props = { kupong: Kupongvy; exempel: boolean; tat?: boolean; rubrik: "h1" | "h2" };

export function RattadKupong({ kupong, exempel, tat = false, rubrik: Rubrik }: Props) {
  const { poang, folketsPoang } = kupong;
  return (
    <section className={`ark ${tat ? "ark-tatt" : ""}`} aria-label={`Rättad kupong vecka ${kupong.vecka}`}>
      <Rattning id={String(kupong.id)} antalRader={kupong.rader.length} fot={kupong.deltagare !== null && <Antalstext antal={kupong.deltagare} testdata={kupong.testdata} />}>
        <header className="arkhuvud" style={{ "--i": kupong.rader.length } as CSSProperties}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <Rubrik className="arkrubrik">Vecka {kupong.vecka}&nbsp;· <span className="whitespace-nowrap">{kupong.spann}</span></Rubrik>
              <p className="dampad">Rättad{kupong.testdata && <> <Testmarke /></>}</p>
            </div>
            {poang && <Provbetyg {...poang} />}
          </div>
          {poang && (
            <p className="facit-vantar mt-2">
              <span className="sr-only">{poang.ratt} av {poang.av}. </span>
              <strong>{omdome(poang)}</strong>
              {folketsPoang && <> Folket fick {folketsPoang.ratt}. Du fick {poang.ratt}.</>}
            </p>
          )}
          {!poang && folketsPoang && <p className="mt-2">Folket fick {folketsPoang.ratt} av {folketsPoang.av}. Du var inte med den här veckan.</p>}
          {exempel && <p className="dampad mt-1 text-sm">Kryssen är en påhittad spelares, så att du kan se hur en rättning ser ut.</p>}
        </header>
        <Resultatrader kupong={kupong} tat={tat} />
      </Rattning>
    </section>
  );
}
