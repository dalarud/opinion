import { redirect } from "next/navigation";
import { addSaving, deleteSaving } from "@/app/actions";
import { ActionForm, Input, Money, Select } from "@/components/form";
import { Notice } from "@/components/ui";
import { db } from "@/lib/db";
import { kr, signedKr } from "@/lib/format";
import { computePlan } from "@/lib/plan";
export const metadata = { title: "Jämför" };
const NAMES = { el: "El", mobil: "Mobil", annat: "Annat" } as Record<string, string>;
export default async function Compare() {
  const r = await computePlan();
  if (!r) redirect("/start");
  const own = await db.ownSaving.findMany({ where: { householdId: r.household.id }, orderBy: { label: "asc" } });
  const yearly = (n: number) => Math.round((n * 12) / r.plan.horizonMonths);
  const rows = ["el", "mobil"].map((cat) => {
    const net = r.plan.slots.filter((s) => s.category === cat).reduce((a, s) => ({ low: a.low + s.net.low, likely: a.likely + s.net.likely }), { low: 0, likely: 0 });
    return { cat, own: own.filter((o) => o.category === cat).reduce((a, o) => a + o.yearlyOre, 0), low: yearly(net.low), likely: yearly(net.likely) };
  });
  const total = rows.reduce((a, x) => ({ own: a.own + x.own, low: a.low + x.low, likely: a.likely + x.likely }), { own: 0, low: 0, likely: 0 });
  const other = own.filter((o) => o.category === "annat").reduce((a, o) => a + o.yearlyOre, 0);
  const diff = total.likely - total.own;
  return (
    <div className="space-y-6">
      <h1>Planen mot din egen besparing</h1>
      <p>Fyll i vad du brukar spara per år på egen hand. Dela upp summan, så att bara el och mobil jämförs.</p>
      <table className="card w-full text-left"><caption className="sr-only">Besparing per år</caption>
        <thead><tr className="border-b-2 border-ink"><th scope="col" className="pl-4">Per år</th><th scope="col" className="px-2 text-right">Själv</th><th scope="col" className="px-2 text-right">Planen</th><th scope="col" className="pr-4 text-right">Lägst</th></tr></thead>
        <tbody>{rows.map((x) => <tr key={x.cat} className="border-b border-line"><th scope="row" className="pl-4 font-normal">{NAMES[x.cat]}</th><td className="num px-2 text-right">{kr(x.own)}</td><td className="num px-2 text-right">{kr(x.likely)}</td><td className="num pr-4 text-right">{kr(x.low)}</td></tr>)}</tbody>
        <tfoot><tr className="font-bold"><th scope="row" className="pl-4">Summa</th><td className="num px-2 text-right">{kr(total.own)}</td><td className="num px-2 text-right">{kr(total.likely)}</td><td className="num pr-4 text-right">{kr(total.low)}</td></tr></tfoot>
      </table>
      {total.own > 0 && <Notice tone={diff > 0 ? "ok" : "warn"}>{diff > 0 ? `Planen ger troligen ${signedKr(diff)} mer per år än du får själv.` : `Du sparar redan ${kr(-diff)} mer per år på egen hand. Fortsätt med din metod.`}</Notice>}
      <p className="text-soft">Planen jämför med dagens avtal. Är din egen besparing redan inräknad i dagens priser ska den inte läggas till planen, för då räknas den två gånger.{other > 0 && ` Utöver detta sparar du ${kr(other)} på annat, som appen inte räknar på.`}</p>
      {own.length > 0 && <ul className="card divide-y divide-line py-1">{own.map((o) => <li key={o.id} className="flex items-center justify-between gap-3 py-2"><span>{o.label} ({NAMES[o.category].toLowerCase()}), <span className="num">{kr(o.yearlyOre)}</span></span><ActionForm action={deleteSaving} submit="Ta bort" quiet className=""><input type="hidden" name="id" value={o.id} /></ActionForm></li>)}</ul>}
      <section className="card"><h2 className="mb-4">Lägg till egen besparing</h2>
        <ActionForm action={addSaving} submit="Lägg till" clear><Input name="label" label="Vad sparar du på?" hint="Till exempel nykundsrabatt mobil." /><Select name="category" label="Område" options={[["el", "El"], ["mobil", "Mobil"], ["annat", "Annat"]]} /><Money name="yearlyOre" label="Besparing per år" /></ActionForm></section>
    </div>
  );
}
