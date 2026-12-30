import { redirect } from "next/navigation";
import { deleteOffer, importOffers, saveCashbackOffer, saveOffer, syncNow } from "@/app/actions";
import { AutoRefresh } from "@/components/client";
import { ActionForm, Check, Field, Input, Money, Select } from "@/components/form";
import { Notice } from "@/components/ui";
import { db } from "@/lib/db";
import { age, gb, isoDate, kr, longDate, oreKwh } from "@/lib/format";
import { syncRunning } from "@/lib/sync";
import { SOURCES } from "@/sources";
export const metadata = { title: "Data" };

export default async function Data() {
  if (!(await db.household.findFirst())) redirect("/start");
  const [offers, cashback, runs, spot] = await Promise.all([
    db.offer.findMany({ where: { active: true }, orderBy: [{ provider: "asc" }, { name: "asc" }] }),
    db.cashbackOffer.findMany({ where: { active: true }, orderBy: { provider: "asc" } }),
    db.syncRun.findMany({ orderBy: { startedAt: "desc" }, take: 80 }),
    db.spotMonth.count(),
  ]);
  const sources = [...SOURCES, { id: "spotpris", name: "Spotpriser (elprisetjustnu.se)", homepage: "https://www.elprisetjustnu.se/elpris-api", access: "Öppet API som får användas fritt.", checkedAt: "2026-12-30" }];
  const own = offers.filter((o) => o.sourceId === "egen");
  const ownCash = cashback.filter((o) => o.sourceId === "egen");
  return (
    <div className="space-y-6">
      {syncRunning() && <><AutoRefresh /><p role="status">Hämtning pågår.</p></>}
      <h1>Priser och källor</h1>
      <p>{offers.length} erbjudanden, {cashback.length} cashbackbelopp och {spot} månader med spotpriser. Allt hämtas automatiskt en gång per dygn när appen är igång.</p>
      <ActionForm action={syncNow} submit="Hämta priser nu" pending="Hämtar, ungefär 20 sekunder …" />
      <section className="card divide-y divide-line py-1">
        {sources.map((s) => {
          const last = runs.find((r) => r.sourceId === s.id && r.finishedAt);
          const ok = runs.find((r) => r.sourceId === s.id && r.ok);
          return (
            <div key={s.id} className="py-3">
              <h2 className="text-lg"><a href={s.homepage} target="_blank" rel="noopener noreferrer" className="text-brand underline">{s.name}</a></h2>
              {!last ? <p>Inte hämtad ännu.</p> : last.ok ? <p>Hämtad {age(last.startedAt)}. {last.count} uppgifter. {last.message}</p> : <Notice tone="bad">Senaste hämtningen misslyckades: {last.message} {ok ? `Senast lyckad ${age(ok.startedAt)}.` : ""}</Notice>}
              <p className="text-base text-soft">{s.access} Kontrollerat {s.checkedAt}.</p>
            </div>
          );
        })}
      </section>
      <Notice>Telenor, Halebop, Fello, Tre och Vimla hämtas inte. Deras priser går inte att läsa säkert, eller så tillåter sidan inte det. Lägg in deras kampanjer själv nedan om de är intressanta.</Notice>
      <details className="card"><summary>Lägg in ett erbjudande</summary>
        <div className="mt-4"><ActionForm action={saveOffer} submit="Spara erbjudandet">
          <Select name="category" label="Område" options={[["mobil", "Mobil"], ["el", "El"]]} />
          <Input name="provider" label="Bolag" /><Input name="name" label="Namn på avtalet" /><Input name="url" type="url" label="Länk till källan" placeholder="https://" />
          <Money name="feeOre" label="Ordinarie pris per månad" /><Money name="campaignFeeOre" label="Kampanjpris per månad" /><Input name="campaignMonths" label="Kampanjen varar" suffix="månader" inputMode="numeric" />
          <Input name="dataGb" label="Surf" suffix="GB, tomt = obegränsad" inputMode="numeric" />
          <Select name="energyType" label="Typ av elpris" options={[["", "Gäller inte"], ["rörligt", "Rörligt"], ["fast", "Fast"]]} />
          <Input name="energyMilli" label="Påslag eller fast elpris" suffix="öre per kWh, med moms" inputMode="decimal" /><Input name="campaignMilli" label="Samma i kampanjen" suffix="öre per kWh" inputMode="decimal" />
          <Input name="bindingMonths" label="Bindningstid" suffix="månader" inputMode="numeric" /><Input name="noticeDays" label="Uppsägningstid" suffix="dagar" inputMode="numeric" defaultValue="30" />
          <Check name="newCustomersOnly" label="Gäller bara nya kunder" defaultChecked /><Input name="quarantineMonths" label="Karenstid för tidigare kunder" suffix="månader" inputMode="numeric" hint="Lämna tomt om du inte vet. Då räknas tidigare kunder inte som nya." />
          <Input name="validFrom" type="date" label="Gäller från" /><Input name="validUntil" type="date" label="Sista dag att teckna" />
          <Money name="startFeeOre" label="Startavgift" /><Money name="welcomeBonusOre" label="Välkomstbonus" /><Input name="welcomeMinMonths" label="Bonusen kräver" suffix="månader som kund" inputMode="numeric" />
          <Input name="terms" label="Villkor i korthet" /><Check name="commission" label="Den som driver appen får provision" />
        </ActionForm></div>
      </details>
      <details className="card"><summary>Importera från CSV</summary>
        <div className="mt-4 space-y-4"><p><a href="/mall.csv">Hämta en tom mall</a>. Ett fel på någon rad stoppar hela filen.</p>
          <ActionForm action={importOffers} submit="Importera"><Field id="file" label="CSV-fil"><input id="file" name="file" type="file" accept=".csv,text/csv" /></Field></ActionForm></div>
      </details>
      <details className="card"><summary>Lägg in cashback från en annan sajt</summary>
        <div className="mt-4"><ActionForm action={saveCashbackOffer} submit="Spara cashbacken">
          <Input name="site" prefix="cb-" label="Cashbacksajt" /><Input name="provider" prefix="cb-" label="Bolag" /><Select name="category" prefix="cb-" label="Område" options={[["mobil", "Mobil"], ["el", "El"]]} /><Money name="amountOre" prefix="cb-" label="Belopp" />
          <Input name="minActiveMonths" prefix="cb-" label="Avtalet måste behållas" suffix="månader" inputMode="numeric" /><Input name="approvalDays" prefix="cb-" label="Brukar godkännas efter" suffix="dagar" inputMode="numeric" /><Input name="claimDays" prefix="cb-" label="Reklamera inom" suffix="dagar" inputMode="numeric" />
          <Check name="newCustomersOnly" label="Gäller bara nya kunder" defaultChecked /><Check name="stackable" label="Villkoren tillåter uttryckligen att den kombineras med annan cashback" />
          <Input name="url" prefix="cb-" type="url" label="Länk till källan" placeholder="https://" /><Input name="terms" prefix="cb-" label="Villkor i korthet" />
        </ActionForm></div>
      </details>
      {(own.length > 0 || ownCash.length > 0) && <section className="card"><h2>Egna uppgifter</h2><ul className="divide-y divide-line">{[...own.map((o) => ({ id: o.id, t: `${o.provider}, ${o.name}` })), ...ownCash.map((o) => ({ id: o.id, t: `${o.site}: ${o.provider}, ${kr(o.amountOre)}` }))].map((o) => <li key={o.id} className="flex items-center justify-between gap-3 py-2"><span>{o.t}</span><ActionForm action={deleteOffer} submit="Ta bort" quiet className=""><input type="hidden" name="id" value={o.id} /></ActionForm></li>)}</ul></section>}
      {(["mobil", "el"] as const).map((cat) => (
        <details key={cat} className="card"><summary>Alla erbjudanden för {cat} ({offers.filter((o) => o.category === cat).length})</summary>
          <ul className="mt-2 divide-y divide-line">
            {offers.filter((o) => o.category === cat).map((o) => (
              <li key={o.id} className="py-2.5">
                <a href={o.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand underline">{o.provider}, {o.name}</a>
                <p>{o.campaignMonths ? `${kr(o.campaignFeeOre ?? o.feeOre)} i ${o.campaignMonths} mån, sedan ` : ""}{kr(o.feeOre)} per månad{o.energyMilli !== null && <>. {o.energyType === "fixed" ? "Fast " : "Påslag "}{o.campaignMilli !== null && o.campaignMilli !== o.energyMilli ? `${oreKwh(o.campaignMilli)}, sedan ` : ""}{oreKwh(o.energyMilli)}</>}{cat === "mobil" && `. ${gb(o.dataGb)}`}</p>
                <p className="text-base text-soft">{o.bindingMonths ? `${o.bindingMonths} mån bindning` : "Ingen bindning"}. {o.newCustomersOnly ? "Nya kunder. " : ""}{o.campaignUntil ? `Kampanj till ${longDate(isoDate(o.campaignUntil))}. ` : o.validUntil ? `Gäller till ${longDate(isoDate(o.validUntil))}. ` : ""}Hämtad {age(o.fetchedAt)}.{o.complaints && " Klagomål eller tillsyn."}</p>
              </li>
            ))}
          </ul>
        </details>
      ))}
      <details className="card"><summary>All cashback ({cashback.length})</summary><ul className="mt-2 divide-y divide-line">{cashback.map((c) => <li key={c.id} className="py-2.5"><a href={c.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand underline">{c.provider}, {kr(c.amountOre)}</a><p className="text-base text-soft">{c.site}. Hämtad {age(c.fetchedAt)}. {c.terms}</p></li>)}</ul></details>
    </div>
  );
}
