import Link from "next/link";
import { redirect } from "next/navigation";
import { AutoRefresh } from "@/components/client";
import { Notice, SourceNote } from "@/components/ui";
import { addMonths } from "@/engine/dates";
import type { SlotPlan } from "@/engine/types";
import { kr, longDate, range, signedKr, today } from "@/lib/format";
import { computePlan } from "@/lib/plan";
import { reminders } from "@/lib/reminders";
import { syncRunning } from "@/lib/sync";

const MODE = { MAXA: "Maxa", LAGOM: "Lagom", TRYGG: "Trygg" };

function Timeline({ slots, months, start }: { slots: SlotPlan[]; months: number; start: string }) {
  const colors = ["bg-[#c9d3ce] text-ink", "bg-brand text-white", "bg-[#a8dcc7] text-ink", "bg-[#14231f] text-white", "bg-[#f4cf8f] text-ink"];
  return (
    <div className="card" aria-hidden="true">
      {slots.map((s) => {
        const parts = [{ name: "Nu", from: 0 }, ...s.steps.map((x) => ({ name: x.provider, from: x.startMonth }))];
        return (
          <div key={s.slotId} className="mb-3">
            <p className="mb-1 text-base font-semibold">{s.label}</p>
            <div className="flex h-9 gap-0.5 overflow-hidden rounded-md">
              {parts.map((p, i) => {
                const width = ((parts[i + 1]?.from ?? months) - p.from) / months;
                return <div key={i} style={{ width: `${width * 100}%` }} className={`flex items-center overflow-hidden px-2 text-base whitespace-nowrap ${i === 0 ? colors[0] : colors[1 + ((i - 1) % 4)]}`}>{width > 0.14 ? p.name : ""}</div>;
              })}
            </div>
          </div>
        );
      })}
      <div className="flex justify-between text-base text-soft"><span>{longDate(start)}</span><span>{longDate(addMonths(start, months))}</span></div>
    </div>
  );
}

function SlotCard({ s }: { s: SlotPlan }) {
  return (
    <section className="card" aria-labelledby={"r-" + s.slotId}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 id={"r-" + s.slotId}>{s.label}</h2>
        <p className="num text-xl font-bold">{s.steps.length ? signedKr(s.net.likely) : "Behåll"}</p>
      </div>
      <p className="mt-1 text-soft">{s.explanation}</p>
      {s.steps.length === 0 && <p className="mt-2">Dagens avtal kostar troligen <strong className="num">{kr(s.keepCost.likely)}</strong> under perioden.</p>}
      {s.rejected && s.rejected.net.likely > 0 && <p className="mt-2 text-soft">Närmast: {s.rejected.provider}, {s.rejected.name}. Troligt utfall {signedKr(s.rejected.net.likely)}.</p>}
      <ol className="mt-4 space-y-4">
        {s.steps.map((x, i) => (
          <li key={x.offerId + x.startMonth} className="border-l-4 border-brand pl-4">
            <h3>{i + 1}. {x.provider}, {x.name}</h3>
            <p>{x.preliminary ? "Kontrollera och beställ" : "Beställ"} {x.orderDate <= today() ? "nu" : "omkring " + longDate(x.orderDate)}. Avtalet startar ungefär {longDate(x.startDate)}.</p>
            {x.preliminary && <p className="font-semibold text-warn">Preliminärt steg</p>}
            {x.cashback.map((c) => <p key={c.id}>Cashback {kr(c.amountOre)} via {c.site}.</p>)}
            <details><summary>Villkor och risker</summary><ul className="list-disc space-y-1 pl-5">{x.risks.map((r) => <li key={r}>{r}</li>)}</ul></details>
            {i === 0 && !x.preliminary && x.orderDate <= today() && <Link href={`/guide/${encodeURIComponent(s.slotId)}`} className="btn mt-2">Gör bytet</Link>}
          </li>
        ))}
      </ol>
      {s.lines.length > 0 && (
        <details className="mt-4 border-t border-line pt-2">
          <summary>Visa uträkningen rad för rad</summary>
          <table className="mt-2 w-full table-fixed text-left text-base">
            <caption className="sr-only">Uträkning för {s.label}</caption>
            <thead><tr className="border-b-2 border-ink">{["Lågt", "Troligt", "Högt"].map((x) => <th key={x} scope="col" className="text-right">{x}</th>)}</tr></thead>
            {s.lines.map((l, i) => (
              <tbody key={i} className="border-b border-line">
                <tr><th colSpan={3} scope="rowgroup" className="pb-0 font-normal"><span className="font-semibold">{l.label}</span><br />{l.detail}<br /><SourceNote source={l.source} /></th></tr>
                <tr>{[l.low, l.likely, l.high].map((n, j) => <td key={j} className="num pt-1 text-right">{kr(n, true)}</td>)}</tr>
              </tbody>
            ))}
            <tfoot className="font-bold">
              <tr><th colSpan={3} scope="rowgroup" className="pb-0">Nettovärde</th></tr>
              <tr>{[s.net.low, s.net.likely, s.net.high].map((n, j) => <td key={j} className="num pt-1 text-right">{kr(n, true)}</td>)}</tr>
            </tfoot>
          </table>
          <p className="mt-2 text-base text-soft">Raderna Behålla är pengar du slipper betala. Övriga rader är vad planen kostar eller ger.</p>
        </details>
      )}
      {s.excluded.length > 0 && (
        <details><summary>Erbjudanden som inte passar dig</summary><ul className="list-disc pl-5">{s.excluded.map((e) => <li key={e.reason}>{e.reason}: {e.count} st</li>)}</ul></details>
      )}
    </section>
  );
}

export default async function PlanPage() {
  const r = await computePlan();
  if (!r) redirect("/start");
  const { plan, built, household, market } = r;
  const now = today();
  if (syncRunning() && market.offers.length === 0)
    return <><AutoRefresh /><h1>Vi hämtar priser</h1><p className="mt-3" role="status">Aktuella el- och mobilavtal läses in från källorna. Det tar ungefär en halv minut första gången. Sidan uppdateras själv.</p></>;
  const due = reminders(household.contracts, household.claims, null, now).filter((x) => x.date <= now);
  const steps = plan.slots.reduce((a, s) => a + s.steps.length, 0);
  const commission = plan.slots.some((s) => s.steps.some((x) => market.offers.find((o) => o.id === x.offerId)?.commission));
  return (
    <div className="space-y-6">
      {syncRunning() && <><AutoRefresh /><p role="status" className="text-soft">Priserna uppdateras. Planen kan ändras om en stund.</p></>}
      {steps > 0 ? (
        <section>
          <h1>Du får troligen <span className="num text-brand">{kr(plan.net.likely)}</span> mer över på {plan.horizonMonths} månader</h1>
          <p className="mt-2 text-lg">Mellan {range(plan.net)}, beroende på elpris och om cashback godkänns.</p>
          <p className="mt-1 text-soft">Läge {MODE[plan.mode]}. {steps} {steps === 1 ? "byte" : "byten"}. Jämfört med att behålla dagens avtal.</p>
        </section>
      ) : built.missing.length > 0 ? (
        <section><h1>Planen går inte att räkna ut än</h1><p className="mt-2 text-lg">Uppgifter saknas. Därför säger vi varken byt eller behåll.</p></section>
      ) : (
        <section><h1>Behåll dina avtal just nu</h1><p className="mt-2 text-lg">Vi hittar inget byte som är värt besväret i läget {MODE[plan.mode]}. Priserna kontrolleras varje dygn.</p></section>
      )}
      {built.missing.length > 0 && <Notice><p className="font-semibold">Det här saknas</p><ul className="list-disc pl-5">{built.missing.map((m) => <li key={m}>{m}</li>)}</ul></Notice>}
      {built.stale > 0 && <Notice>{built.stale} erbjudanden är äldre än 30 dagar och används inte. <Link href="/data" className="underline">Uppdatera under Data</Link></Notice>}
      {due.length > 0 && (
        <section className="rounded-xl bg-warn-bg p-5 text-warn">
          <h2>Att göra nu</h2>
          <ul className="mt-2 space-y-2">{due.map((d) => <li key={d.key}><Link href={d.href} className="font-semibold underline">{d.title}</Link><br />{d.text}</li>)}</ul>
        </section>
      )}
      {steps > 0 && <Timeline slots={plan.slots} months={plan.horizonMonths} start={plan.today} />}
      {plan.slots.map((s) => <SlotCard key={s.slotId} s={s} />)}
      <p className="text-soft">{commission ? "Något av erbjudandena i planen kan ge ersättning till den som driver appen. Det påverkar inte ordningen." : "Ingen får provision för förslagen i planen."} <Link href="/jamfor" className="text-brand underline">Jämför planen med vad du redan sparar</Link></p>
    </div>
  );
}
