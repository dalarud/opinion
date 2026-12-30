import Link from "next/link";
import { notFound } from "next/navigation";
import { orderStep } from "@/app/actions";
import { Checklist } from "@/components/client";
import { ActionForm, Check, Input } from "@/components/form";
import { Notice } from "@/components/ui";
import { age, kr, longDate, oreKwh, today } from "@/lib/format";
import { pagePlan } from "@/lib/session";
export const metadata = { title: "Bytesguide" };

export default async function Guide({ params }: { params: Promise<{ slot: string }> }) {
  const slotId = decodeURIComponent((await params).slot);
  const r = await pagePlan();
  const plan = r.plan.slots.find((s) => s.slotId === slotId);
  const step = plan?.steps[0];
  const offer = r.market.offers.find((o) => o.id === step?.offerId);
  if (!plan || !step || !offer) return notFound();
  const el = plan.category === "el";
  const cashback = step.cashback.map((c) => ({ ...c, url: r.market.cashback.find((x) => x.id === c.id)!.url }));
  const campaign = step.variant === "kampanj" && offer.campaignMonths;
  const items = [
    { text: `Kontrollera att priset stämmer: ${campaign ? `${kr(offer.campaignFeeOre ?? offer.feeOre)} per månad i ${offer.campaignMonths} månader, sedan ` : ""}${kr(offer.feeOre)} per månad${offer.energyMilli !== null ? ` och ${oreKwh(offer.energyMilli)} ${offer.energyType === "fixed" ? "i fast elpris" : "i ordinarie påslag"}` : ""}.`, href: offer.url, link: `Öppna ${offer.provider}` },
    { text: "Läs villkoren: bindningstid, uppsägningstid och vem kampanjen gäller för." },
    ...(el ? [{ text: "Ta fram ditt anläggnings-id. Det har 18 siffror och står på elnätsfakturan. Skriv det bara hos elbolaget, aldrig här." }]
      : [{ text: "Ta reda på vem som står på abonnemanget. Numret måste stå på samma person som beställer." }]),
    ...cashback.map((c) => ({ text: `Logga in på ${c.site}, stäng av annonsblockerare och klicka dig vidare därifrån. Beställ i samma fönster och utan andra rabattkoder.`, href: c.url, link: `Öppna ${step.provider} hos ${c.site}` })),
    { text: el ? "Beställ och signera själv med BankID. Det nya elbolaget sköter bytet. Säg upp ditt gamla avtal själv om det behövs." : "Beställ, välj Behåll nummer och signera själv med BankID. Säg inte upp det gamla abonnemanget först, då kan du förlora numret." },
    { text: "Ta en skärmbild på orderbekräftelsen och spara ordernumret." },
    { text: "Kom ihåg att du har 14 dagars ångerrätt när du beställer på nätet." },
  ];
  return (
    <div className="space-y-6">
      <div><h1>Byt till {step.provider}</h1><p className="mt-2 text-lg">{plan.label}, {step.name}. Start omkring {longDate(step.startDate)}.</p>
        <p className="text-soft">Priset hämtades {age(offer.fetchedAt)}.</p></div>
      <section className="card"><h2>Checklista</h2><Checklist id={step.offerId} items={items} /></section>
      <Notice><p className="font-semibold">Tänk på</p><ul className="list-disc pl-5">{step.risks.map((x) => <li key={x}>{x}</li>)}<li>Bolaget kan göra en kreditupplysning. Många på kort tid kan påverka din kreditvärdighet.</li></ul></Notice>
      {offer.terms && <details><summary>Källans villkorstext</summary><p>{offer.terms}</p></details>}
      <section className="card">
        <h2>När du har beställt</h2>
        <p className="mb-4 text-soft">Då uppdaterar vi avtal, kalender och cashback. Vi skickar inget till bolaget.</p>
        <ActionForm action={orderStep} submit="Jag har beställt">
          <input type="hidden" name="slot" value={slotId} /><input type="hidden" name="offerId" value={offer.id} />
          <Input name="orderedAt" type="date" label="Beställt" defaultValue={today()} />
          <Input name="startDate" type="date" label="Avtalet startar" defaultValue={step.startDate} hint="Står i orderbekräftelsen." />
          {cashback.length > 0 && <Check name="viaCashback" label={`Jag gick via ${cashback.map((c) => c.site).join(" och ")}`} defaultChecked />}
          {cashback.length > 0 && <Input name="orderRef" label="Ordernummer" hint="Behövs om cashbacken uteblir." />}
        </ActionForm>
      </section>
      <p><Link href={`/forslag/${encodeURIComponent(slotId)}`} className="text-brand underline">Tillbaka till förslaget</Link></p>
    </div>
  );
}
