import type { CSSProperties, ReactNode } from "react";
import type { Kupongvy, Rad, Radresultat } from "@/lib/kupong";
import { VALORDNING } from "@/lib/rattning";
import { Avgors } from "./Ark";
import { Facitring, Kryss, R } from "./Penna";

function tolka({ facit, mitt }: Radresultat) {
  const rattVal = facit && !facit.struken ? facit.ratt : null;
  return { rattVal, fick: rattVal && mitt ? (mitt === rattVal ? "Rätt" : "Fel") : null };
}

function Radram({ rad, res, ordning, children }: { rad: Rad; res: Radresultat; ordning: number; children: ReactNode }) {
  return (
    <li className="rad" style={{ "--i": ordning } as CSSProperties}>
      <span className="nummer">{rad.nummer}{tolka(res).fick === "Rätt" && <R />}</span>
      {children}
    </li>
  );
}

/** Ett tecken med ditt kryss och facits ring ovanpå. Används i båda vyerna. */
function Tecken({ rad, res, val }: { rad: Rad; res: Radresultat; val: Rad["val"][number]["val"] }) {
  const { rattVal, fick } = tolka(res);
  return (
    <span className="markering">
      <span className={res.mitt === val ? "tecken tecken-kryssat" : "tecken"}>{val}</span>
      {res.mitt === val && <Kryss rad={rad.nummer} />}
      {rattVal === val && fick !== "Rätt" && <Facitring />}
    </span>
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
                <h2 className="fraga">{rad.fraga}</h2>
                {fick && <span className="sr-only">{fick}.</span>}
                {res.facit?.struken && <p className="facittext">Struken. Det gick inte att avgöra.</p>}
                {res.modigt && <p className="facittext">Modigt rätt. Färre än var femte trodde som du.</p>}
                {res.vadHande && <p className="vad-hande">{res.vadHande}</p>}
              </div>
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
              {!res.facit && <Avgors rad={rad} />}
            </div>
          </Radram>
        );
      })}
    </ol>
  );
}

/** Förra veckan i liten form: en rad per fråga, med 1 X 2 som på en kupong. */
export function Miniatyrrader({ kupong }: { kupong: Kupongvy }) {
  return (
    <ol className="miniatyr">
      {kupong.rader.map((rad, i) => {
        const res = kupong.resultat[rad.id]!;
        const { rattVal, fick } = tolka(res);
        const ord = (v: string | null | undefined) => rad.val.find((x) => x.val === v)?.text;
        return (
          <Radram key={rad.id} rad={rad} res={res} ordning={i}>
            <div className="radinnehall">
              <h3>{rad.fraga}</h3>
              <span className="sr-only">
                {fick && `${fick}. `}{res.mitt && `Ditt kryss: ${ord(res.mitt)}. `}
                {res.facit?.struken ? "Struken. " : `Rätt svar: ${ord(rattVal)}. `}Folket: {ord(res.folket?.val)}.
              </span>
              <span className={res.facit?.struken ? "tecken3 tecken3-struken" : "tecken3"} aria-hidden="true">
                {VALORDNING.map((v) => (
                  <span key={v} data-folket={res.folket?.val === v || undefined}>
                    {rad.val.some((x) => x.val === v) && <Tecken rad={rad} res={res} val={v} />}
                  </span>
                ))}
              </span>
            </div>
          </Radram>
        );
      })}
    </ol>
  );
}
