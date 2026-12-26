import type { Metadata } from "next";
import Link from "next/link";
import { Fragment } from "react";
import { Testmarke } from "@/components/Ark";
import { Sidhuvud } from "@/components/Sidhuvud";
import { hamtaDb } from "@/db";
import { AMNEN, arAmne, hamtaArkiv } from "@/lib/arkiv";
import { nu, testlage } from "@/lib/miljo";
import { veckospann } from "@/lib/tid";

export const metadata: Metadata = { title: "Så gick det", description: "Alla avgjorda frågor: vad folk trodde och vad det blev." };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function SaGickDet({ searchParams }: Props) {
  const q = await searchParams;
  const sok = typeof q.sok === "string" ? q.sok.trim().slice(0, 80) : "";
  const amne = arAmne(q.amne) ? q.amne : undefined;
  const sida = Math.min(500, Math.max(1, Number.parseInt(String(q.sida ?? "1"), 10) || 1));
  const { rader, fler } = await hamtaArkiv(await hamtaDb(), nu(), testlage(), { sok, amne, sida });
  const lank = (a: string | undefined, s = 1) => {
    const p = new URLSearchParams({ ...(sok && { sok }), ...(a && { amne: a }), ...(s > 1 && { sida: String(s) }) });
    return p.size ? `/sa-gick-det?${p}` : "/sa-gick-det";
  };

  return (
    <div className="spalt">
      <Sidhuvud rubrik="Så gick det" fakta="Vad folk trodde och vad det blev, fråga för fråga" />
      <form className="filter filter-sok" action="/sa-gick-det" role="search">
        <label>Sök<input type="search" name="sok" defaultValue={sok} key={sok} maxLength={80} /></label>
        {amne && <input type="hidden" name="amne" value={amne} />}
        <button type="submit" className="knapp knapp-tom">Sök</button>
      </form>
      <nav className="amnesval" aria-label="Ämne">
        {[undefined, ...AMNEN].map((a) => <Link key={a ?? "alla"} href={lank(a)} aria-current={a === amne ? "true" : undefined}>{a ?? "Alla"}</Link>)}
      </nav>
      {rader.map((r, i) => {
        const ny = i === 0 || rader[i - 1]!.vecka !== r.vecka || rader[i - 1]!.ar !== r.ar;
        return (
          <Fragment key={r.slug}>
            {ny && (
              <h2 className="veckorubrik">
                <Link href={`/kupong/${r.ar}-${r.vecka}`}>Vecka {r.vecka}</Link> <span className="dampad">{veckospann(r.ar, r.vecka)}</span> {r.testdata && <Testmarke />}
              </h2>
            )}
            <article className="rad">
              <div className="nummer"><span className="amne">{r.amne}</span></div>
              <div className="radinnehall">
                <div className="radtext">
                  <h3 className="fraga"><Link href={`/fraga/${r.slug}`} className="radlank">{r.fraga}</Link></h3>
                </div>
                <div className="arkivsvar">
                  {r.blev ? (
                    <>
                      <p className="svarstext">
                        {r.andel !== null && <span className="overstrykning" style={{ width: `${r.andel}%` }} />}
                        <span><span className="sr-only">Det blev: </span>{r.blev}</span>
                      </p>
                      {r.andel !== null && <p className="fin">{r.andel} % trodde det</p>}
                    </>
                  ) : <p className="facittext">Struken</p>}
                </div>
              </div>
            </article>
          </Fragment>
        );
      })}
      {rader.length === 0 && <p className="tomt">{sok || amne ? <>Inget stämmer med din sökning. <Link href="/sa-gick-det">Visa allt</Link></> : "Ingen fråga är avgjord än."}</p>}
      {(sida > 1 || fler) && (
        <nav className="blad" aria-label="Fler sidor">
          {sida > 1 && <Link href={lank(amne, sida - 1)}>Nyare</Link>}
          {fler && <Link href={lank(amne, sida + 1)}>Äldre</Link>}
        </nav>
      )}
      <p className="fin tomt">Alla får vara med, så svaren är inte ett mått på hela svenska folket.</p>
    </div>
  );
}
