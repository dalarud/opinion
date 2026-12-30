import Link from "next/link";
import type { Contract } from "@prisma/client";
import { deleteContract, saveContract } from "@/app/actions";
import { ContractFields, type ContractValues } from "@/components/contract-fields";
import { ActionForm } from "@/components/form";
import { Notice, SourceNote } from "@/components/ui";
import { gb, isoDate, isoOrNull, kr, longDate, oreKwh, priceLine, today } from "@/lib/format";
import { currentContracts } from "@/lib/plan";
import { pageHousehold } from "@/lib/session";
export const metadata = { title: "Avtal" };

const money = (n: number | null) => (n === null ? undefined : String(n / 100).replace(".", ","));
const energy = (n: number | null) => (n === null ? undefined : String(n / 1000).replace(".", ","));
const values = (c: Contract): ContractValues => ({
  label: c.label, provider: c.provider, feeOre: money(c.feeOre), campaignFeeOre: money(c.campaignFeeOre), campaignUntil: isoOrNull(c.campaignUntil) ?? undefined,
  newFeeOre: money(c.newFeeOre), newFeeFrom: isoOrNull(c.newFeeFrom) ?? undefined, energyType: c.assigned ? "assigned" : c.energyType ?? undefined,
  energyMilli: energy(c.energyMilli), campaignMilli: energy(c.campaignMilli), bindingUntil: isoOrNull(c.bindingUntil) ?? undefined, noticeDays: String(c.noticeDays),
  exitFeeType: c.exitFeeType ?? "", exitFeeOre: money(c.exitFeeOre), locked: c.locked, unlimited: c.category === "mobil" && c.dataGb === null, dataGb: c.dataGb === null ? undefined : String(c.dataGb).replace(".", ","),
});

export default async function Contracts({ searchParams }: { searchParams: Promise<{ bytt?: string; ny?: string }> }) {
  const h = await pageHousehold();
  const q = await searchParams;
  const now = today();
  const current = currentContracts(h.contracts, now);
  const old = h.contracts.filter((c) => !current.includes(c));
  const add = q.ny === "el" || q.ny === "mobil" ? q.ny : null;
  if (add)
    return (
      <div className="space-y-6">
        <h1>{add === "el" ? "Nytt elavtal" : "Nytt mobilabonnemang"}</h1>
        <ActionForm action={saveContract} submit="Spara avtalet"><ContractFields category={add} prefix="ny-" /></ActionForm>
        <p><Link href="/avtal" className="text-brand underline">Tillbaka utan att spara</Link></p>
      </div>
    );
  return (
    <div className="space-y-6">
      <h1>Dina avtal</h1>
      {q.bytt && <Notice tone="ok">Bytet är sparat. Kalendern och planen är uppdaterade.</Notice>}
      {current.length === 0 && <p className="text-lg">Inga avtal ännu.</p>}
      {current.map((c) => (
        <details key={c.id} className="card py-3" name="avtal">
          <summary className="text-ink"><span className="inline-block w-[calc(100%-1.5rem)] align-top"><span className="block">{c.label}</span><span className="block font-normal text-soft">{c.provider}, {priceLine(c, now)}</span></span></summary>
          {c.note && <p className="mt-2">{c.note}</p>}
          <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-5 gap-y-1">
            <dt className="text-soft">Månadsavgift</dt><dd className="num">{kr(c.feeOre, c.feeOre % 100 !== 0)}</dd>
            {c.category === "el" && <><dt className="text-soft">{c.energyType === "fixed" ? "Fast elpris" : "Påslag"}</dt><dd>{c.energyMilli === null ? "Saknas" : oreKwh(c.energyMilli)}</dd></>}
            {c.category === "mobil" && <><dt className="text-soft">Surf du behöver</dt><dd>{gb(c.dataGb)}</dd></>}
            {c.startDate && isoDate(c.startDate) > now && <><dt className="text-soft">Startar</dt><dd>{longDate(isoDate(c.startDate))}</dd></>}
            {c.campaignUntil && <><dt className="text-soft">Rabatt</dt><dd>{c.campaignFeeOre !== null && kr(c.campaignFeeOre) + " per månad "}till {longDate(isoDate(c.campaignUntil))}</dd></>}
            {c.newFeeFrom && c.newFeeOre !== null && <><dt className="text-soft">Nytt pris</dt><dd>{kr(c.newFeeOre)} från {longDate(isoDate(c.newFeeFrom))}</dd></>}
            <dt className="text-soft">Bundet till</dt><dd>{c.bindingUntil ? longDate(isoDate(c.bindingUntil)) : "Ingen bindning"}</dd>
            <dt className="text-soft">Uppsägning</dt><dd>{c.noticeDays} dagar</dd>
          </dl>
          <p className="mt-2"><SourceNote source={{ kind: c.sourceUrl ? "erbjudande" : "uppgift", text: c.sourceText, url: c.sourceUrl ?? undefined, date: isoDate(c.updatedAt) }} /></p>
          <details className="mt-3 border-t border-line pt-2">
            <summary>Ändra eller ta bort</summary>
            <div className="mt-3 space-y-5">
              <ActionForm action={saveContract} submit="Spara ändringar"><input type="hidden" name="id" value={c.id} /><ContractFields category={c.category as "el" | "mobil"} values={values(c)} prefix={c.id} /></ActionForm>
              <ActionForm action={deleteContract} submit={`Ta bort ${c.label}`} quiet><input type="hidden" name="id" value={c.id} /></ActionForm>
            </div>
          </details>
        </details>
      ))}
      <p className="flex flex-wrap gap-3"><Link href="/hamta" className="btn">Hämta avtal</Link><Link href="/avtal?ny=mobil" className="btn-quiet">Lägg till mobil</Link><Link href="/avtal?ny=el" className="btn-quiet">Lägg till elavtal</Link></p>
      {old.length > 0 && <details><summary>Avslutade avtal</summary><ul className="list-disc pl-5">{old.map((c) => <li key={c.id}>{c.label}: {c.provider}{c.endDate && `, slutar ${longDate(isoDate(c.endDate))}`}</li>)}</ul></details>}
    </div>
  );
}
