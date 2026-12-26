import type { Metadata } from "next";
import Link from "next/link";
import { Redmeny } from "@/components/redaktion/Redmeny";
import { Sidhuvud } from "@/components/Sidhuvud";
import { hamtaDb } from "@/db";
import { hamtaLoften, STATUSTEXT, type Lofte } from "@/lib/loften";
import { nu } from "@/lib/miljo";
import { kravRedaktor } from "@/lib/redaktor";
import { dagIDag, langtDatum } from "@/lib/tid";

export const metadata: Metadata = { title: "Löften" };

export default async function Loften() {
  await kravRedaktor();
  const alla = await hamtaLoften(await hamtaDb(), true);
  const idag = dagIDag(nu());
  const utkast = alla.filter((l) => l.publicering === "utkast");
  const publ = alla.filter((l) => l.publicering === "publicerad");
  const forsenade = publ.filter((l) => l.status === "vantar" && l.senast < idag);
  const grupper: [string, Lofte[]][] = [
    ["Tiden har gått ut, sätt facit", forsenade], ["Utkast", utkast],
    ["Väntar", publ.filter((l) => l.status === "vantar" && l.senast >= idag)], ["Avgjorda", publ.filter((l) => l.status !== "vantar")],
  ];
  return (
    <>
      <Sidhuvud rubrik="Löften" fakta={`${publ.length} publicerade, ${utkast.length} utkast`} />
      <Redmeny har="/redaktion/loften" />
      <p className="tomt"><Link href="/redaktion/loften/nytt" className="knapp">Nytt löfte</Link></p>
      {grupper.filter(([, l]) => l.length > 0).map(([namn, l]) => (
        <section key={namn}>
          <h2 className="veckorubrik">{namn}</h2>
          <ul>{l.map((x) => (
            <li key={x.id} className="redpost">
              <Link href={`/redaktion/loften/${x.id}`} className="fraga">{x.lofte}</Link>
              <p className="dampad">{x.person}. {x.status === "vantar" ? `Avgörs senast ${langtDatum(x.senast)}` : STATUSTEXT[x.status]}</p>
            </li>
          ))}</ul>
        </section>
      ))}
    </>
  );
}
