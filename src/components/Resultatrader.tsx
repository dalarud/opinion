import type { CSSProperties } from "react";
import type { Kupongvy, Rad, Radresultat } from "@/lib/kupong";
import { Avgors } from "./Ark";
import { Kryss, R, Ring } from "./Penna";

function Resultatrad({ rad, res, ordning, tat }: { rad: Rad; res: Radresultat; ordning: number; tat: boolean }) {
  const { facit, folket, mitt } = res;
  const rattVal = facit && !facit.struken ? facit.ratt : null;
  const fick = rattVal && mitt ? (mitt === rattVal ? "Rätt" : "Fel") : null;
  const Rubrik = tat ? "h3" : "h2";
  return (
    <li className="rad" style={{ "--i": ordning } as CSSProperties}>
      <div className="marginal">
        <span className="nummer">{rad.nummer}</span>
        {fick === "Rätt" && <R />}
      </div>
      <div className="min-w-0">
        <Rubrik className="fraga">{rad.fraga}</Rubrik>
        {fick && <span className="sr-only">{fick}.</span>}
        <ul className="svarslista">
          {rad.val.map(({ val, text }) => {
            const andel = folket?.andel[val];
            return (
              <li key={val}>
                <span className="ruta ruta-svar">
                  <span className="tecken">{val}</span>
                  {mitt === val && <Kryss rad={rad.nummer} />}
                  {rattVal === val && fick !== "Rätt" && <Ring />}
                </span>
                <span className="svarstext">
                  {andel !== undefined && <span className="overstrykning" style={{ width: `${andel}%` }} />}
                  <span>{text}</span>
                </span>
                {andel !== undefined && <span className="siffra">{andel} %</span>}
                <span className="sr-only">
                  {mitt === val && " Ditt kryss."}{rattVal === val && " Rätt svar."}
                </span>
              </li>
            );
          })}
        </ul>
        {facit?.struken && <p className="facittext">Struken. Det gick inte att avgöra.</p>}
        {res.modigt && <p className="facittext">Modigt rätt. Färre än var femte trodde som du.</p>}
        {res.vadHande && !tat && <p className="vad-hande">{res.vadHande}</p>}
        {!facit && <Avgors rad={rad} />}
      </div>
    </li>
  );
}

/** Rader som inte går att ändra: ditt kryss, folkets svar och facit när det finns. */
export function Resultatrader({ kupong, tat = false }: { kupong: Kupongvy; tat?: boolean }) {
  return (
    <ol>
      {kupong.rader.map((rad, i) => (
        <Resultatrad key={rad.id} rad={rad} res={kupong.resultat[rad.id]!} ordning={i} tat={tat} />
      ))}
    </ol>
  );
}
