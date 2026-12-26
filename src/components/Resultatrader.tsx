import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import type { Kupongvy, Rad, Radresultat } from "@/lib/kupong";
import { langtDatum } from "@/lib/tid";
import { Avgors, Radnummer } from "./Ark";
import { Facitring, Kryss, R } from "./Penna";

function tolka({ facit, mitt }: Radresultat) {
  const rattVal = facit && !facit.struken ? facit.ratt : null;
  return { rattVal, fick: rattVal && mitt ? (mitt === rattVal ? "Rätt" : "Fel") : null };
}

function Radram({ rad, res, ordning, children }: { rad: Rad; res: Radresultat; ordning: number; children: ReactNode }) {
  return (
    <li className="rad" style={{ "--i": ordning } as CSSProperties}>
      <Radnummer rad={rad}>{tolka(res).fick === "Rätt" && <R rad={rad.nummer} />}</Radnummer>
      {children}
    </li>
  );
}

/** Ett tecken med ditt kryss och facits ring ovanpå. Används i båda vyerna. */
function Tecken({ rad, res, val }: { rad: Rad; res: Radresultat; val: Rad["val"][number]["val"] }) {
  const { rattVal, fick } = tolka(res);
  return (
    <span className="markering">
      <span className="tecken">{val}</span>
      {res.mitt === val && <Kryss rad={rad.nummer} />}
      {rattVal === val && fick !== "Rätt" && <Facitring rad={rad.nummer} />}
    </span>
  );
}

/** Folkets fördelning med ditt kryss och facit. */
export function Svarslista({ rad, res }: { rad: Rad; res: Radresultat }) {
  const { rattVal } = tolka(res);
  return (
    <ul className="svarslista">
      {rad.val.map(({ val, text }) => {
        const andel = res.folket?.andel[val];
        return (
          <li key={val} data-storst={res.folket?.val === val || undefined}>
            <Tecken rad={rad} res={res} val={val} />
            <span className="svarstext">
              {andel !== undefined && <span className="overstrykning" style={{ width: `${andel}%` }} />}
              <span>{text}</span>
            </span>
            {andel !== undefined && <span className="andel">{andel} %</span>}
            <span className="sr-only">{res.mitt === val && " Ditt kryss."}{rattVal === val && " Rätt svar."}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** Hela resultatet: ditt kryss, folkets fördelning och facit när det finns. */
export function Resultatrader({ kupong }: { kupong: Kupongvy }) {
  return (
    <ol>
      {kupong.rader.map((rad, i) => {
        const res = kupong.resultat[rad.id]!;
        const { rattVal, fick } = tolka(res);
        return (
          <Radram key={rad.id} rad={rad} res={res} ordning={i}>
            <div className="radinnehall">
              <div className="radtext">
                <h2 className="fraga">{res.facit ? <Link href={`/fraga/${rad.slug}`} className="radlank">{rad.fraga}</Link> : rad.fraga}</h2>
                {fick && <span className="sr-only">{fick}.</span>}
                {rattVal && <p className="blev">Det blev: {rad.val.find((v) => v.val === rattVal)?.text}</p>}
                {res.facit?.struken && <p className="facittext">Struken. Det gick inte att avgöra.</p>}
                {res.rattades && <p className="fin mt-2">Facit rättades {langtDatum(res.rattades)}.</p>}
                {res.modigt && <p className="facittext">Modigt rätt. Färre än var femte trodde som du.</p>}
                {res.vadHande && <p className="vad-hande">{res.vadHande}</p>}
              </div>
              <Svarslista rad={rad} res={res} />
              {!res.facit && <Avgors rad={rad} />}
            </div>
          </Radram>
        );
      })}
    </ol>
  );
}

/** Förra veckan i korthet: vad det blev och hur många som trodde det. */
export function Kortrader({ kupong }: { kupong: Kupongvy }) {
  return (
    <ol className="kort">
      {kupong.rader.map((rad, i) => {
        const res = kupong.resultat[rad.id]!;
        const { rattVal, fick } = tolka(res);
        const andel = rattVal ? res.folket?.andel[rattVal] : undefined;
        return (
          <Radram key={rad.id} rad={rad} res={res} ordning={i}>
            <div className="kortinnehall">
              <h3>{rad.fraga}</h3>
              {fick && <span className="sr-only">Du hade {fick.toLowerCase()}.</span>}
              {rattVal ? (
                <p className="facit-vantar">
                  <span className="svarstext">
                    {andel !== undefined && <span className="overstrykning" style={{ width: `${andel}%` }} />}
                    <span>{rad.val.find((v) => v.val === rattVal)?.text}</span>
                  </span>
                  {andel !== undefined && <span className="andel">{andel} %</span>}
                </p>
              ) : <p className="facittext">Struken</p>}
            </div>
          </Radram>
        );
      })}
    </ol>
  );
}
