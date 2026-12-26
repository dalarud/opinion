import type { Kupongvy } from "@/lib/kupong";
import { procent } from "@/lib/rattning";
import { MINST_VILL, VILLVAL } from "@/lib/vill";
import { Antalstext, Testmarke } from "./Ark";

function Stapel({ andel, text }: { andel: number; text: string }) {
  return (
    <p className="stapel">
      <span className="overstrykning" style={{ width: `${andel}%` }} />
      <span><strong>{andel} %</strong> {text}</span>
    </p>
  );
}

/** Avståndet mellan vad folk vill och vad de tror är huvudsaken. */
export function Villsvar({ kupong }: { kupong: Kupongvy }) {
  const rader = kupong.rader.filter((r) => kupong.resultat[r.id]?.vill);
  if (rader.length === 0) return null;
  return (
    <section id="vill" className="ark mt-8" aria-labelledby="vill-rubrik" tabIndex={-1}>
      <header className="arkhuvud">
        <div>
          <h2 id="vill-rubrik" className="arkrubrik">Vad folk vill</h2>
          <p className="dampad">Jämfört med vad de tror{kupong.testdata && <Testmarke />}</p>
        </div>
      </header>
      {rader.map((rad) => {
        const v = kupong.resultat[rad.id]!.vill!;
        const pct = v.visas ? procent(VILLVAL.map((k) => v.fordelning[k])) : [];
        return (
          <div key={rad.id} className="rad">
            <span className="nummer">{rad.nummer}</span>
            <div className="villresultat">
              <h3 className="fraga">{rad.villFraga}</h3>
              {v.visas ? (
                <>
                  <Stapel andel={pct[0]!} text="vill det" />
                  <Stapel andel={v.trorBlirAv} text="tror att det blir av" />
                  <p className="mt-4">
                    {pct[1]} % vill det inte och {pct[2]} % vet inte.
                    {v.onsketankande && <> Av dem som vill det tror {v.onsketankande.villJa} % på det, av övriga {v.onsketankande.ovriga} %.</>}
                  </p>
                  <div className="mt-3"><Antalstext antal={v.antal} /></div>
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
