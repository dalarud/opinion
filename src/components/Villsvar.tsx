import type { Kupongvy } from "@/lib/kupong";
import { procent } from "@/lib/rattning";
import { MINST_VILL, VILLTEXT, VILLVAL } from "@/lib/vill";
import { Antalstext } from "./Ark";

export function Villsvar({ kupong }: { kupong: Kupongvy }) {
  const rader = kupong.rader.filter((r) => kupong.resultat[r.id]?.vill);
  if (rader.length === 0) return null;
  return (
    <section id="vill" className="ark mt-6" aria-labelledby="vill-rubrik" tabIndex={-1}>
      <header className="arkhuvud"><h2 id="vill-rubrik" className="arkrubrik">Vad folk vill</h2></header>
      {rader.map((rad) => {
        const v = kupong.resultat[rad.id]!.vill!;
        const pct = v.visas ? procent(VILLVAL.map((k) => v.fordelning[k])) : [];
        return (
          <div key={rad.id} className="rad">
            <div className="marginal"><span className="nummer">{rad.nummer}</span></div>
            <div className="min-w-0">
              <h3 className="fraga">{rad.villFraga}</h3>
              {v.visas ? (
                <>
                  <p className="avstand"><span>{pct[0]} % vill det.</span> <span>{v.trorBlirAv} % tror att det blir av.</span></p>
                  <ul className="svarslista svarslista-utan-ruta">
                    {VILLVAL.map((k, i) => (
                      <li key={k}>
                        <span className="svarstext">
                          <span className="overstrykning" style={{ width: `${pct[i]}%` }} />
                          <span>{VILLTEXT[k]}</span>
                        </span>
                        <span className="siffra">{pct[i]} %</span>
                      </li>
                    ))}
                  </ul>
                  {v.onsketankande && (
                    <p className="my-2">Av dem som vill det tror {v.onsketankande.villJa} % på det, av övriga {v.onsketankande.ovriga} %.</p>
                  )}
                  <Antalstext antal={v.antal} testdata={kupong.testdata} />
                </>
              ) : (
                <p className="dampad">Visas när minst {MINST_VILL} har svarat.</p>
              )}
            </div>
          </div>
        );
      })}
    </section>
  );
}
