import type { Kupongvy } from "@/lib/kupong";
import { procent } from "@/lib/rattning";
import { MINST_VILL, VILLVAL } from "@/lib/vill";
import { Antalstext } from "./Ark";

/** Folkets affisch. Avståndet mellan vad man vill och vad man tror är huvudsaken. */
export function Villsvar({ kupong, bara }: { kupong: Kupongvy; bara?: number }) {
  const rader = kupong.rader.filter((r) => kupong.resultat[r.id]?.vill && (!bara || r.id === bara));
  if (rader.length === 0) return null;
  return (
    <section id="vill" className="affisch" aria-label="Vad folk vill" tabIndex={-1}>
      <h2 className="sr-only">Vad folk vill</h2>
      {rader.map((rad) => {
        const v = kupong.resultat[rad.id]!.vill!;
        const pct = v.visas ? procent(VILLVAL.map((k) => v.fordelning[k])) : [];
        return (
          <article key={rad.id}>
            <h3>{rad.villFraga}</h3>
            {v.visas ? (
              <>
                <p className="avstand">
                  <span>{pct[0]} % vill det.</span> <span>{v.trorBlirAv} % tror att det blir av.</span>
                </p>
                <p>
                  {pct[1]} % vill det inte och {pct[2]} % vet inte.
                  {v.onsketankande && <> Av dem som vill det tror {v.onsketankande.villJa} % på det, av övriga {v.onsketankande.ovriga} %.</>}
                </p>
                <Antalstext antal={v.antal} testdata={kupong.testdata} />
              </>
            ) : (
              <p>Visas när minst {MINST_VILL} har svarat.</p>
            )}
          </article>
        );
      })}
    </section>
  );
}
