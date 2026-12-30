import { redirect } from "next/navigation";
import { addCard, addHistory, deleteCard, deleteEverything, deleteHistory, saveSettings } from "@/app/actions";
import { ActionForm, Check, Input, Money, Select } from "@/components/form";
import { isoDate, longDate } from "@/lib/format";
import { loadHousehold } from "@/lib/plan";
export const metadata = { title: "Inställningar" };
const k = (n: number) => String(n / 100).replace(".", ",");
export default async function Settings() {
  const h = await loadHousehold();
  if (!h) redirect("/start");
  return (
    <div className="space-y-8">
      <h1>Inställningar</h1>
      <section className="card">
        <ActionForm action={saveSettings} submit="Spara inställningar">
          <h2>Så letar vi</h2>
          <Select name="mode" label="Läge" defaultValue={h.mode} options={[["MAXA", "Maxa: många byten, minst 100 kr per byte"], ["LAGOM", "Lagom: högst två byten per år"], ["TRYGG", "Trygg: varningar, byt bara när vinsten är säker"]]} />
          <Money name="minGainOre" label="Minsta vinst per byte" defaultValue={k(h.minGainOre)} hint="Används i Lagom och Trygg." />
          <Input name="horizonMonths" label="Planens längd" suffix="12 till 24 månader" inputMode="numeric" defaultValue={h.horizonMonths} />
          <Input name="maxBindingMonths" label="Längsta bindningstid du accepterar" suffix="månader" inputMode="numeric" defaultValue={h.maxBindingMonths} />
          <Money name="hourlyRateOre" label="Vad är en timme av din tid värd?" defaultValue={k(h.hourlyRateOre)} hint="0 betyder att din tid inte räknas in." />
          <Input name="minutesPerSwitch" label="Tid per byte" suffix="minuter" inputMode="numeric" defaultValue={h.minutesPerSwitch} />
          <Check name="campaignsRecur" label="Anta att dagens kampanjer finns även längre fram" hint="Ger en längre plan med fler byten. De stegen är osäkra och räknas inte i lågt utfall." defaultChecked={h.campaignsRecur} />
          <h2 className="pt-4">El</h2>
          <Select name="zone" label="Elområde" defaultValue={h.zone} options={["SE1", "SE2", "SE3", "SE4"].map((z) => [z, z])} />
          <Input name="annualKwh" label="Årsförbrukning" suffix="kWh" inputMode="numeric" defaultValue={h.annualKwh} />
          <Check name="electricHeating" label="Huset värms med el" defaultChecked={h.electricHeating} />
          <Check name="allowSpot" label="Föreslå rörligt pris" defaultChecked={h.allowSpot} />
          <Check name="allowFixed" label="Föreslå fast pris" defaultChecked={h.allowFixed} />
          <Check name="avoidComplaints" label="Dölj elbolag med många klagomål eller pågående tillsyn" defaultChecked={h.avoidComplaints} />
          <h2 className="pt-4">Cashback</h2>
          <Input name="cashbackSites" label="Sajter där du är medlem" hint="Skilj flera åt med komma. Refunder hämtas automatiskt." defaultValue={h.cashbackSites.join(", ")} />
        </ActionForm>
      </section>
      <section className="card space-y-4">
        <h2>Kort med bonus</h2>
        {h.cards.map((c) => <div key={c.id} className="flex items-center justify-between gap-3"><span>{c.name}, {k(c.bonusBp)} %</span><ActionForm action={deleteCard} submit={`Ta bort ${c.name}`} quiet className=""><input type="hidden" name="id" value={c.id} /></ActionForm></div>)}
        <ActionForm action={addCard} submit="Lägg till kort" clear>
          <Input name="name" label="Kortets namn" hint="Skriv aldrig kortnumret." /><Input name="percent" label="Bonus på köp" suffix="%" inputMode="decimal" />
          <Check name="onEl" label="Gäller elräkningen" defaultChecked /><Check name="onMobil" label="Gäller mobilräkningen" defaultChecked />
        </ActionForm>
      </section>
      <section className="card space-y-4">
        <h2>Bolag du har lämnat</h2>
        {h.history.map((x) => <div key={x.id} className="flex items-center justify-between gap-3"><span>{x.provider}, slutade {longDate(isoDate(x.endedAt))}</span><ActionForm action={deleteHistory} submit={`Ta bort ${x.provider}`} quiet className=""><input type="hidden" name="id" value={x.id} /></ActionForm></div>)}
        <ActionForm action={addHistory} submit="Lägg till bolag" clear><Input name="provider" label="Bolag" /><Input name="endedAt" type="date" label="Slutade ungefär" /></ActionForm>
      </section>
      <section className="card space-y-4">
        <h2>Dina uppgifter</h2>
        <p>Allt ligger i din egen databas. Ladda ner en kopia eller radera allt när du vill.</p>
        <p><a href="/api/export" className="btn-quiet">Ladda ner mina uppgifter</a></p>
        <ActionForm action={deleteEverything} submit="Radera allt" pending="Raderar …" quiet><Input name="confirm" label="Skriv RADERA för att ta bort allt" hint="Det går inte att ångra." /></ActionForm>
      </section>
    </div>
  );
}
