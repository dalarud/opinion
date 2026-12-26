import type { Metadata } from "next";
import Link from "next/link";
import { Loftesrad } from "@/components/Loftesrad";
import { Sidhuvud } from "@/components/Sidhuvud";
import { hamtaDb } from "@/db";
import { AMNEN, arAmne } from "@/lib/arkiv";
import { filtrera, hamtaLoften, MINST_AVGJORDA, personfacit, STATUSTEXT, type Loftesstatus } from "@/lib/loften";
import { nu, testlage } from "@/lib/miljo";
import { dagIDag } from "@/lib/tid";

export const metadata: Metadata = { title: "Löften", description: "Vad makthavare har lovat, med datum och källa. Och hur det gick." };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function Loften({ searchParams }: Props) {
  const q = await searchParams;
  const alla = await hamtaLoften(await hamtaDb(), testlage());
  const personer = [...new Set(alla.map((l) => l.person))].sort((a, b) => a.localeCompare(b, "sv"));
  const status = typeof q.status === "string" && Object.hasOwn(STATUSTEXT, q.status) ? (q.status as Loftesstatus) : undefined;
  const amne = arAmne(q.amne) ? q.amne : undefined;
  const person = personer.find((p) => p === q.person);
  const lista = filtrera(alla, { status, amne, person });
  const facit = personfacit(alla).filter((p) => !person || p.person === person);
  const vantar = alla.filter((l) => l.status === "vantar").length;

  return (
    <div className="spalt">
      <Sidhuvud rubrik="Vad lovade de?" fakta={`${vantar} löften väntar på facit, ${alla.length - vantar} är avgjorda`}>
        <p>Konkreta löften från makthavare, med datum och källa. Samma krav gäller alla partier.</p>
      </Sidhuvud>
      <form className="filter" action="/loften">
        <label>Status
          <select name="status" defaultValue={status ?? ""} key={status}>
            <option value="">Alla</option>
            {Object.entries(STATUSTEXT).map(([k, t]) => <option key={k} value={k}>{t}</option>)}
          </select>
        </label>
        <label>Ämne
          <select name="amne" defaultValue={amne ?? ""} key={amne}>
            <option value="">Alla</option>
            {AMNEN.map((a) => <option key={a}>{a}</option>)}
          </select>
        </label>
        <label>Person
          <select name="person" defaultValue={person ?? ""} key={person}>
            <option value="">Alla</option>
            {personer.map((p) => <option key={p}>{p}</option>)}
          </select>
        </label>
        <button type="submit" className="knapp knapp-tom">Visa</button>
      </form>
      {facit.length > 0 && !status && !amne && (
        <section className="personfacit" aria-label="Andel infriade löften">
          {facit.map((p) => (
            <p key={p.person}>
              <span className="stor">{Math.round((p.infriade * 100) / p.avgjorda)} % infriat</span>
              <span>{p.person}, {p.roll}: {p.infriade} av {p.avgjorda} avgjorda löften infriade{p.delvis > 0 && `, ${p.delvis} delvis`}.</span>
            </p>
          ))}
          <p className="fin">Andelen visas först när minst {MINST_AVGJORDA} av en persons löften är avgjorda.</p>
        </section>
      )}
      <ul>{lista.map((l) => <Loftesrad key={l.id} l={l} idag={dagIDag(nu())} />)}</ul>
      {lista.length === 0 && <p className="tomt">{alla.length === 0 ? "Inga löften är publicerade än." : <>Inga löften stämmer med ditt val. <Link href="/loften">Visa alla</Link></>}</p>}
    </div>
  );
}
