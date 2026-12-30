import { addClaim, deleteClaim, payApproved, updateClaim } from "@/app/actions";
import { Copy } from "@/components/client";
import { ActionForm, Input, Money, Select } from "@/components/form";
import { claimMail } from "@/lib/claim-mail";
import { isoDate, kr, longDate, today } from "@/lib/format";
import { approvalRate, claimDeadline } from "@/lib/plan";
import { pageHousehold } from "@/lib/session";
export const metadata = { title: "Cashback" };
const STATUS: [string, string][] = [["FORVANTAD", "Förväntad"], ["REGISTRERAD", "Registrerad"], ["GODKAND", "Godkänd"], ["UTBETALD", "Utbetald"], ["UTEBLIVEN", "Utebliven"]];
export default async function CashbackPage() {
  const h = await pageHousehold();
  const claims = [...h.claims].sort((a, b) => b.orderedAt.getTime() - a.orderedAt.getTime());
  const sum = (s: string[]) => claims.filter((c) => s.includes(c.status)).reduce((a, c) => a + (c.status === "UTBETALD" ? c.paidOre ?? c.amountOre : c.amountOre), 0);
  const rate = approvalRate(h.claims);
  const now = today();
  return (
    <div className="space-y-6">
      <h1>Cashback</h1>
      <dl className="grid grid-cols-3 gap-3">
        {[["Väntar", sum(["FORVANTAD", "REGISTRERAD"])], ["Kan tas ut", sum(["GODKAND"])], ["Utbetalt", sum(["UTBETALD"])]].map(([t, n]) => <div key={t} className="card p-3"><dt className="text-base text-soft">{t}</dt><dd className="num text-lg font-bold">{kr(n as number)}</dd></div>)}
      </dl>
      {sum(["GODKAND"]) > 0 && <ActionForm action={payApproved} submit="Markera allt godkänt som utbetalt" quiet />}
      {claims.map((c) => {
        const deadline = claimDeadline(c);
        const waited = (Date.parse(now) - c.orderedAt.getTime()) / 86_400_000;
        const mail = ["FORVANTAD", "REGISTRERAD", "UTEBLIVEN"].includes(c.status) ? claimMail(c) : null;
        const urgent = (c.status === "FORVANTAD" && waited >= 7) || (c.status === "REGISTRERAD" && waited > (c.approvalDays ?? 90) + 14) || c.status === "UTEBLIVEN";
        return (
          <section key={c.id} className="card" aria-labelledby={c.id}>
            <div className="flex flex-wrap items-baseline justify-between gap-x-4"><h2 id={c.id}>{c.provider}</h2><p className="num text-lg font-bold">{kr(c.amountOre)}</p></div>
            <p>{c.site}. {STATUS.find(([s]) => s === c.status)?.[1]}. Köp {longDate(isoDate(c.orderedAt))}.</p>
            {c.status === "FORVANTAD" && deadline && <p className={deadline < now ? "text-bad" : "text-warn"}>{deadline < now ? `Fristen för anmälan gick ut ${longDate(deadline)}.` : `Saknas köpet hos ${c.site}? Anmäl senast ${longDate(deadline)}.`}</p>}
            <details className="mt-2"><summary>Uppdatera</summary>
              <div className="mt-3 space-y-4">
                <ActionForm action={updateClaim} submit="Spara">
                  <input type="hidden" name="id" value={c.id} />
                  <Select prefix={c.id} name="status" label="Status" defaultValue={c.status} options={STATUS} />
                  <Input prefix={c.id} name="orderRef" label="Ordernummer" defaultValue={c.orderRef} />
                  <Money prefix={c.id} name="paidOre" label="Utbetalt belopp" hint="Fyll i om det skiljer sig." defaultValue={c.paidOre === null ? "" : String(c.paidOre / 100)} />
                  <Input prefix={c.id} name="claimedAt" type="date" label="Reklamerat" defaultValue={c.claimedAt ? isoDate(c.claimedAt) : ""} />
                </ActionForm>
                <ActionForm action={deleteClaim} submit="Ta bort" quiet><input type="hidden" name="id" value={c.id} /></ActionForm>
              </div>
            </details>
            {mail && (
              <details open={urgent && !c.claimedAt}><summary>Färdigt mejl om saknad cashback</summary>
                <p className="mt-2"><strong>Ämne:</strong> {mail.subject}</p>
                <pre className="my-3 rounded-md bg-page p-3 font-sans whitespace-pre-wrap">{mail.body}</pre>
                <div className="flex flex-wrap gap-3"><a className="btn" href={`mailto:?subject=${encodeURIComponent(mail.subject)}&body=${encodeURIComponent(mail.body)}`}>Öppna i mejlen</a><Copy text={mail.body} label="Kopiera texten" /></div>
              </details>
            )}
          </section>
        );
      })}
      <p className="text-soft">Planen räknar med {Math.round(rate.permille / 10)} % chans att cashback godkänns. {rate.own ? `Det bygger på ${rate.own} avslutade ärenden och ett försiktigt utgångsläge.` : "Det är ett antagande som anpassas efter dina egna utfall."}</p>
      <details className="card"><summary>Bevaka en cashback till</summary>
        <p className="my-3 text-soft">Byten du gör via planen och mejl från Refunder läggs till automatiskt.</p>
        <ActionForm action={addClaim} submit="Lägg till" clear>
          <Input name="site" label="Cashbacksajt" defaultValue="Refunder" /><Input name="provider" label="Butik" /><Money name="amountOre" label="Förväntat belopp" />
          <Input name="orderedAt" type="date" label="Köpdatum" defaultValue={now} /><Input name="orderRef" label="Ordernummer" />
        </ActionForm>
      </details>
    </div>
  );
}
