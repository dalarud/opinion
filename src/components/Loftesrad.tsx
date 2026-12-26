import Link from "next/link";
import { STATUSTEXT, type Lofte } from "@/lib/loften";
import { langtDatum } from "@/lib/tid";
import { Testmarke } from "./Ark";
import { R } from "./Penna";

function Kalla({ namn, url }: { namn: string; url: string | null }) {
  return url ? <a href={url} rel="noopener">{namn}</a> : <>{namn}</>;
}

/** Ett löfte: vem, vad, när, källa, vad som räknas och hur det gick. */
export function Loftesrad({ l, idag, niva: Rubrik = "h2" }: { l: Lofte; idag: string; niva?: "h2" | "h3" }) {
  const vantar = l.status === "vantar";
  return (
    <li id={l.slug} className="rad">
      <div className="nummer">
        <span className="amne">{l.amne}</span>
        {l.status === "infriat" && <R rad={l.id} />}
      </div>
      <article className="radinnehall lofte">
        <div className="radtext">
          <Rubrik className="fraga">{l.arCitat ? `”${l.lofte}”` : l.lofte}</Rubrik>
          <p className="lofte-vem">
            {l.person}, {l.roll}{l.parti && ` (${l.parti})`} {l.publicering === "utkast" ? <Testmarke>Utkast</Testmarke> : l.testdata && <Testmarke />}
          </p>
          <p className="fin">{l.arCitat ? "Sagt" : "Återgivet"} {langtDatum(l.datum)}. Källa: <Kalla namn={l.kalla} url={l.kallaUrl} /></p>
          {l.publicering === "utkast" && l.anteckning && <p className="fin mt-3">Att göra före publicering: {l.anteckning}</p>}
        </div>
        <div className="lofte-facit">
          <p className={vantar ? "status" : "status status-avgjord"}>{STATUSTEXT[l.status]}</p>
          <p>{vantar
            ? l.senast < idag ? `Skulle ha varit klart ${langtDatum(l.senast)}. Facit kommer.` : `Avgörs senast ${langtDatum(l.senast)}.`
            : <>{l.motivering} {l.avgjortKallaUrl && <Kalla namn="Källa" url={l.avgjortKallaUrl} />}</>}</p>
          <p className="fin">Räknas som infriat: {l.kriterium}{!vantar && ` Senast ${langtDatum(l.senast)}.`}</p>
          {l.fragaSlug && <p className="fin"><Link href={`/fraga/${l.fragaSlug}`}>Se frågan i kupongen</Link></p>}
        </div>
        {l.rattelser.map((r) => <p key={r.datum + r.text} className="lofte-svar fin">Rättat {langtDatum(r.datum)}. {r.text}</p>)}
        {l.svar && <p className="lofte-svar"><span className="font-medium">Svar från {l.person}:</span> {l.svar}</p>}
      </article>
    </li>
  );
}
