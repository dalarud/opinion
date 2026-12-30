import Link from "next/link";
import { notFound } from "next/navigation";
import { Copy } from "@/components/client";
import { SourceNote } from "@/components/ui";
import { gb, kr, longDate, priceLine, shortDate, signedKr, today } from "@/lib/format";
import { cancellation, challenge, firstYearFee } from "@/lib/letters";
import { currentContracts } from "@/lib/plan";
import { pagePlan } from "@/lib/session";
export const metadata = { title: "Förslag" };

const Letter = ({ mail }: { mail: { subject: string; body: string } }) => (
  <div className="mt-3">
    <pre className="mb-3 rounded-md bg-page p-3 font-sans break-words whitespace-pre-wrap">{mail.body}</pre>
    <p className="flex flex-wrap gap-3"><a className="btn-quiet" href={`mailto:?subject=${encodeURIComponent(mail.subject)}&body=${encodeURIComponent(mail.body)}`}>Öppna i mejlen</a><Copy text={mail.body} label="Kopiera" /></p>
  </div>
);

export default async function Proposal({ params }: { params: Promise<{ slot: string }> }) {
  const slotId = decodeURIComponent((await params).slot);
  const { plan, household, market } = await pagePlan();
  const s = plan.slots.find((x) => x.slotId === slotId);
  const now = today();
  const c = currentContracts(household.contracts, now).find((x) => x.slot === slotId);
  if (!s || !c) return notFound();
  const first = s.steps[0];
  // Finns inget byte pressar vi med det billigaste som täcker behovet, även om det inte är värt att byta till.
  const rival = first || c.category === "el"
    ? market.offers.find((o) => (first ? o.id === first.offerId : o.provider === s.rejected?.provider && o.name === s.rejected?.name))
    : market.offers.filter((o) => o.category === "mobil" && o.provider !== c.provider && firstYearFee(o) < c.feeOre && (o.dataGb === null || (c.dataGb !== null && o.dataGb >= c.dataGb))).sort((a, b) => firstYearFee(a) - firstYearFee(b))[0];
  return (
    <div className="space-y-6">
      <div>
        <p className="text-soft">{s.label}. {c.provider}, {priceLine(c, now)}</p>
        <h1 className="mt-1">{first ? `${first.orderDate <= now ? "Byt" : `Byt ${shortDate(first.orderDate)}`} till ${first.provider}` : `Behåll ${c.provider}`}</h1>
        {first && <p className="num mt-1 text-4xl font-bold text-brand">{signedKr(s.net.likely)}</p>}
        <p className="mt-2 text-lg">{s.explanation}</p>
        {!first && <p className="mt-2 text-soft">Avtalet kostar troligen {kr(s.keepCost.likely)} på {plan.horizonMonths} månader.</p>}
        {!first && s.rejected && s.rejected.net.likely > 0 && <p className="mt-1 text-soft">Närmast var {s.rejected.provider}, {s.rejected.name}: {signedKr(s.rejected.net.likely)}.</p>}
        {c.category === "mobil" && <p className="mt-1 text-soft">Vi letar bland avtal med {c.dataGb === null ? "obegränsad surf" : `minst ${gb(c.dataGb)}`}. Använder du mindre? <Link href="/avtal" className="text-brand underline">Ändra det</Link>, så finns ofta billigare val.</p>}
        {first && !first.preliminary && first.orderDate <= now && <p className="mt-4"><Link href={`/guide/${encodeURIComponent(slotId)}`} className="btn">Gör bytet</Link></p>}
      </div>

      {s.steps.length > 0 && (
        <section className="card"><h2>{s.steps.length === 1 ? "Bytet" : "Stegen"}</h2>
          <ol className="mt-2 divide-y divide-line">{s.steps.map((x) => (
            <li key={x.offerId + x.startMonth} className="py-3">
              <p className="font-semibold">{x.provider}, {x.name}</p>
              <p className="text-soft">{x.orderDate <= now ? "Beställ nu" : `Beställ omkring ${longDate(x.orderDate)}`}. Startar ungefär {longDate(x.startDate)}.{x.preliminary && " Preliminärt, kontrolleras då."}</p>
              {x.cashback.map((b) => <p key={b.id} className="text-soft">{kr(b.amountOre)} i cashback via {b.site}.</p>)}
              <details><summary>Risker</summary><ul className="list-disc space-y-1 pl-5">{x.risks.map((r) => <li key={r}>{r}</li>)}</ul></details>
            </li>
          ))}</ol>
        </section>
      )}

      {rival && (
        <section className="card"><h2>{first ? `Utmana ${c.provider} först` : `Utmana ${c.provider}`}</h2>
          <p className="mt-1">{first ? "Be dem om ett bättre pris innan du byter. Säger de ja slipper du bytet." : `Be dem om ett bättre pris. Vi har skrivit ett meddelande som hänvisar till ${rival.provider}.`}</p>
          <details><summary>Färdigt meddelande</summary><Letter mail={challenge(c, rival)} /></details>
          <p className="mt-1 text-soft">Fick du ett nytt pris? <Link href="/avtal" className="text-brand underline">Ändra avtalet</Link>, så räknar vi om.</p>
        </section>
      )}
      {first && <details><summary>Behöver du säga upp avtalet själv?</summary><p className="mt-1">Det nya bolaget brukar sköta bytet. Annars kan du använda det här.</p><Letter mail={cancellation(c)} /></details>}

      {s.lines.length > 0 && (
        <details><summary>Uträkningen rad för rad</summary>
          <table className="card mt-2 w-full table-fixed text-left text-base">
            <caption className="sr-only">Uträkning för {s.label}</caption>
            <thead><tr className="border-b-2 border-ink">{["Lågt", "Troligt", "Högt"].map((x) => <th key={x} scope="col" className="px-2 text-right">{x}</th>)}</tr></thead>
            {s.lines.map((l, i) => (
              <tbody key={i} className="border-b border-line">
                <tr><th colSpan={3} scope="rowgroup" className="px-2 pb-0 font-normal"><span className="font-semibold">{l.label}</span><br />{l.detail}<br /><SourceNote source={l.source} /></th></tr>
                <tr>{[l.low, l.likely, l.high].map((n, j) => <td key={j} className="num px-2 pt-1 text-right">{kr(n, true)}</td>)}</tr>
              </tbody>
            ))}
            <tfoot className="font-bold">
              <tr><th colSpan={3} scope="rowgroup" className="px-2 pb-0">Nettovärde</th></tr>
              <tr>{[s.net.low, s.net.likely, s.net.high].map((n, j) => <td key={j} className="num px-2 pt-1 text-right">{kr(n, true)}</td>)}</tr>
            </tfoot>
          </table>
          <p className="mt-2 text-base text-soft">Raderna Behålla är pengar du slipper betala. Övriga rader är vad planen kostar eller ger.</p>
        </details>
      )}
      {s.excluded.length > 0 && <details><summary>Erbjudanden som inte passar dig</summary><ul className="list-disc pl-5">{s.excluded.map((e) => <li key={e.reason}>{e.reason}: {e.count} st</li>)}</ul></details>}
    </div>
  );
}
