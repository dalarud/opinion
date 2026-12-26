import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { Antalstext, Avgors, Testmarke } from "@/components/Ark";
import { Dela } from "@/components/Dela";
import { Svarslista } from "@/components/Resultatrader";
import { Sidhuvud } from "@/components/Sidhuvud";
import { Villsvar } from "@/components/Villsvar";
import { hamtaDb } from "@/db";
import { blevText, gemen, hamtaFraga } from "@/lib/arkiv";
import { nu, testlage } from "@/lib/miljo";
import { deltagarId } from "@/lib/session";
import { langtDatum } from "@/lib/tid";

type Props = { params: Promise<{ slug: string }> };
const hamta = cache(async (slug: string) => hamtaFraga(await hamtaDb(), slug, await deltagarId(), nu(), testlage()));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const f = await hamta((await params).slug);
  if (!f) return { title: "Frågan finns inte" };
  const blev = blevText(f.rad, f.res);
  const bild = { url: `/api/bild/fraga/${f.rad.slug}`, width: 1200, height: 630, alt: f.rad.fraga };
  return {
    title: f.rad.fraga,
    description: blev ? `Det blev: ${gemen(blev)}. Se vad folk trodde.` : "Tippa nästa vecka och se hur det gick.",
    openGraph: { title: f.rad.fraga, images: [bild] }, twitter: { card: "summary_large_image", images: [bild] },
  };
}

export default async function Fragesida({ params }: Props) {
  const f = await hamta((await params).slug);
  if (!f) notFound();
  const { kupong, rad, res, senare, rattelser } = f;
  const blev = blevText(rad, res);
  return (
    <div className="spalt">
      <Sidhuvud rubrik={rad.fraga} fakta={<>{rad.amne} · Vecka {kupong.vecka}, {kupong.spann} {kupong.utkast ? <Testmarke>Utkast</Testmarke> : kupong.testdata && <Testmarke />}</>}>
        {blev && <p className="utfall">Det blev: {gemen(blev)}.</p>}
        {res.facit?.struken && <p className="utfall">Struken. Det gick inte att avgöra.</p>}
        {!res.facit && <p>Inte avgjord än.</p>}
        {rad.forklaring && <p>{rad.forklaring}</p>}
      </Sidhuvud>
      {rattelser.length > 0 && (
        <section className="avsnitt">
          <h2>Rättelse</h2>
          {rattelser.map((r) => <p key={r.datum + r.text} className="brodtext">{langtDatum(r.datum)}: {r.text}</p>)}
        </section>
      )}
      <section className="avsnitt">
        <h2>Vi trodde</h2>
        {res.folket ? (
          <>
            <Svarslista rad={rad} res={res} />
            {kupong.deltagare !== null && <Antalstext antal={kupong.deltagare} testdata={kupong.testdata} />}
          </>
        ) : <p>Folkets svar visas när du har lämnat in, så att ingen påverkas. <Link href="/">Till kupongen</Link></p>}
      </section>
      <Villsvar kupong={kupong} bara={rad.id} />
      {res.vadHande && (
        <section className="avsnitt">
          <h2>Vad som hände</h2>
          <p className="brodtext">{res.vadHande}</p>
          <p className="fin">Källa: {res.facitUrl ?? rad.kallaUrl ? <a href={(res.facitUrl ?? rad.kallaUrl)!} rel="noopener">{rad.kalla}</a> : rad.kalla}</p>
        </section>
      )}
      {senare.length > 0 && (
        <section className="avsnitt">
          <h2>Senare</h2>
          <ul className="grid gap-4">
            {senare.map((s) => (
              <li key={s.datum + s.text}><p className="fin">{langtDatum(s.datum)}</p><p className="brodtext">{s.text} {s.kallaUrl && <a href={s.kallaUrl} rel="noopener">Källa</a>}</p></li>
            ))}
          </ul>
        </section>
      )}
      <section className="avsnitt">
        <Avgors rad={rad} />
        <div className="flex flex-wrap items-center gap-3">
          <Dela etikett="Dela frågan" text={rad.fraga} vag={`/fraga/${rad.slug}`} />
          <Link href="/" className="knapp knapp-tom">Tippa nästa vecka</Link>
        </div>
        <p className="fin">Folkfacit är gratis. Varje vecka tippar folk vad som händer och får facit.</p>
      </section>
    </div>
  );
}
