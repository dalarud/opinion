import Link from "next/link";
import { redirect } from "next/navigation";
import { longDate, today } from "@/lib/format";
import { computePlan } from "@/lib/plan";
import { reminders } from "@/lib/reminders";
export const metadata = { title: "Kalender" };
export default async function Calendar() {
  const r = await computePlan();
  if (!r) redirect("/start");
  const now = today();
  const items = reminders(r.household.contracts, r.household.claims, r.plan, now);
  const months = Map.groupBy(items, (x) => x.date.slice(0, 7));
  return (
    <div className="space-y-6">
      <h1>Kalender</h1>
      <p>Påminnelserna räknas fram ur dina avtal, din plan och dina cashbackärenden.</p>
      <p><a href="/kalender.ics" className="btn-quiet">Hämta till din kalender</a></p>
      {items.length === 0 && <p className="card">Inget att bevaka ännu. Fyll i bindningstid och kampanjslut under <Link href="/avtal" className="text-brand underline">Avtal</Link>.</p>}
      {[...months].map(([m, list]) => (
        <section key={m}>
          <h2 className="mb-2 first-letter:uppercase">{new Date(m + "-15").toLocaleDateString("sv-SE", { month: "long", year: "numeric" })}</h2>
          <ul className="card divide-y divide-line py-1">
            {list.map((x) => <li key={x.key} className="py-3"><p className={x.date <= now ? "font-semibold text-warn" : "text-soft"}>{x.date <= now ? "Nu" : longDate(x.date)}</p><Link href={x.href} className="font-semibold text-brand underline">{x.title}</Link><p>{x.text}</p></li>)}
          </ul>
        </section>
      ))}
    </div>
  );
}
