import Link from "next/link";
import { after } from "next/server";
import { saveKwh } from "@/app/actions";
import { AutoRefresh } from "@/components/client";
import { ActionForm, Input } from "@/components/form";
import { addMonths } from "@/engine/dates";
import { db } from "@/lib/db";
import { age, isoDate, kr, priceLine, range, shortDate, today } from "@/lib/format";
import { currentContracts } from "@/lib/plan";
import { reminders } from "@/lib/reminders";
import { pagePlan } from "@/lib/session";
import { runSync, syncRunning } from "@/lib/sync";

type Next = { title: string; text: string; href: string; button: string; more?: string };

export default async function Overview() {
  const { plan, built, household: h, market } = await pagePlan();
  const now = today();
  const running = await syncRunning();
  const newest = await db.syncRun.findFirst({ orderBy: { startedAt: "desc" } });
  // Reserv om den schemalagda hämtningen inte har gått.
  if (!running && process.env.AUTO_SYNC !== "off" && Date.now() - (newest?.startedAt.getTime() ?? 0) > 5 * 3_600_000) after(() => runSync({}));

  if (!h.contracts.length)
    return (
      <div className="space-y-5">
        {running && <AutoRefresh />}
        <h1>Nu behöver vi dina avtal</h1>
        <p className="text-lg">Vi kan läsa dem ur din Gmail eller en PDF. Sedan jämför vi dem med marknaden varje dag.</p>
        <p className="flex flex-wrap gap-3"><Link href="/hamta" className="btn">Hämta avtal</Link><Link href="/avtal" className="btn-quiet">Lägg in själv</Link></p>
      </div>
    );
  if (!market.offers.length)
    return <><AutoRefresh /><h1>Vi hämtar priser</h1><p className="mt-3" role="status">Det tar ungefär en halv minut första gången. Sidan uppdateras själv.</p></>;

  const contracts = currentContracts(h.contracts, now).sort((a, b) => Number(a.locked) - Number(b.locked));
  const slot = (id: string) => plan.slots.find((s) => s.slotId === id);
  const steps = plan.slots.flatMap((s) => s.steps.slice(0, 1).map((step) => ({ s, step })));
  const ready = steps.filter(({ step }) => !step.preliminary && step.orderDate <= now).sort((a, b) => b.s.net.likely - a.s.net.likely)[0];
  const todo = reminders(h.contracts, h.claims, null, now);
  const due = todo.filter((x) => x.date <= now);
  const upcoming = [...todo.filter((x) => x.date > now), ...steps.filter(({ step }) => step.orderDate > now).map(({ s, step }) => ({ date: step.orderDate, title: `Dags att byta ${s.label.toLowerCase()} till ${step.provider}` }))].sort((a, b) => a.date.localeCompare(b.date))[0];

  const next: Next | null = ready
    ? { title: `Byt ${ready.s.label.toLowerCase()} till ${ready.step.provider}`, text: `Ger troligen ${kr(ready.s.net.likely)} på ${plan.horizonMonths} månader. Det tar ungefär ${h.minutesPerSwitch} minuter.`, href: `/guide/${encodeURIComponent(ready.s.slotId)}`, button: "Gör bytet", more: `/forslag/${encodeURIComponent(ready.s.slotId)}` }
    : due[0] ? { title: due[0].title, text: due[0].text, href: due[0].href, button: "Öppna" } : null;
  const rest = due.filter((d) => ready || d !== due[0]).slice(0, 3);
  const fetched = market.offers.reduce((a, o) => (o.fetchedAt > a ? o.fetchedAt : a), market.offers[0].fetchedAt);
  const commission = steps.some(({ step }) => market.offers.find((o) => o.id === step.offerId)?.commission);

  return (
    <div className="space-y-8">
      {running && <AutoRefresh />}
      <section>
        {steps.length > 0 ? (
          <>
            <h1 className="text-xl font-semibold text-soft">Så mycket mer kan du få över till {shortDate(addMonths(now, plan.horizonMonths)).replace(/^\d+ /, "")}</h1>
            <p className="num mt-1 text-6xl font-bold tracking-tight text-brand">{kr(plan.net.likely)}</p>
            {plan.net.low !== plan.net.high && <p className="mt-2 text-soft">Mellan {range(plan.net)}, beroende på elpris och cashback.</p>}
          </>
        ) : built.missing.length > 0 ? (
          <><h1>Planen går inte att räkna ut än</h1><ul className="mt-2 list-disc pl-5">{built.missing.map((m) => <li key={m}>{m}</li>)}</ul></>
        ) : (
          <><h1>Du har redan bra avtal</h1><p className="mt-2 text-lg">Inget byte är värt besväret just nu. Vi jämför med marknaden varje dygn.</p></>
        )}
      </section>

      <section className="rounded-xl bg-brand p-5 text-white" aria-labelledby="nasta">
        <p id="nasta" className="font-semibold text-mint">Nästa steg</p>
        {next ? (
          <>
            <h2 className="mt-1 text-2xl">{next.title}</h2>
            <p className="mt-1">{next.text}</p>
            <p className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
              <Link href={next.href} className="inline-flex min-h-11 items-center rounded-md bg-white px-5 font-semibold text-brand hover:bg-mint focus-visible:outline-white">{next.button}</Link>
              {next.more && <Link href={next.more} className="inline-flex min-h-11 items-center font-semibold underline focus-visible:outline-white">Varför?</Link>}
            </p>
          </>
        ) : <><h2 className="mt-1 text-2xl">Inget att göra nu</h2>{upcoming && <p className="mt-1">Nästa gång är {shortDate(upcoming.date)}: {upcoming.title}</p>}</>}
      </section>

      <section aria-labelledby="avtal">
        <h2 id="avtal" className="mb-2">Dina avtal</h2>
        <ul className="card divide-y divide-line py-1">
          {contracts.map((c) => {
            const s = slot(c.slot), step = s?.steps[0];
            const verdict = c.locked ? "Jämförs inte" : !s ? "Går inte att jämföra än" : step ? `${step.orderDate <= now ? "Byt till" : `Byt ${shortDate(step.orderDate)} till`} ${step.provider}` : "Behåll";
            const row = (
              <>
                <span className="flex items-baseline justify-between gap-4"><span className="font-semibold">{c.label}</span>{step && <span className="num font-bold text-brand">+{kr(s!.net.likely)}</span>}</span>
                <span className="block text-soft">{c.provider}, {priceLine(c, now)}</span>
                <span className={step ? "block font-semibold text-brand" : "block text-soft"}>{verdict}</span>
              </>
            );
            return <li key={c.id}>{s ? <Link href={`/forslag/${encodeURIComponent(c.slot)}`} className="block py-3 hover:bg-page">{row}</Link> : <div className="py-3">{row}</div>}</li>;
          })}
        </ul>
      </section>

      {(rest.length > 0 || h.kwhGuessed) && (
        <section aria-labelledby="kolla">
          <h2 id="kolla" className="mb-2">Att kolla</h2>
          <ul className="card divide-y divide-line py-1">
            {rest.map((d) => <li key={d.key} className="py-3"><Link href={d.href} className="font-semibold text-brand underline">{d.title}</Link><p className="text-soft">{d.text}</p></li>)}
            {h.kwhGuessed && contracts.some((c) => c.category === "el") && (
              <li className="py-3"><p className="font-semibold">Hur mycket el använder du per år?</p><p className="mb-3 text-soft">Vi räknar med {h.annualKwh.toLocaleString("sv-SE")} kWh, men det är en gissning. Rätt siffra står på fakturan från elnätet.</p>
                <ActionForm action={saveKwh} submit="Spara" quiet><Input name="annualKwh" label="Årsförbrukning" suffix="kWh" inputMode="numeric" /></ActionForm></li>
            )}
          </ul>
        </section>
      )}
      <p className="text-soft">Priserna hämtades {age(isoDate(fetched))}. {commission ? "Något av erbjudandena kan ge ersättning till den som driver appen. Det påverkar inte ordningen." : "Ingen får provision för förslagen."}</p>
    </div>
  );
}
