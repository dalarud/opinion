import type { Metadata } from "next";
import Link from "next/link";
import { Testmarke } from "@/components/Ark";
import { InteAn } from "@/components/InteAn";
import { hamtaKuponger } from "@/lib/hamta";

export const metadata: Metadata = { title: "Så gick det" };

export default async function SaGickDet() {
  const rattade = (await hamtaKuponger()).filter((k) => k.vy.rattad);
  return (
    <InteAn rubrik="Så gick det">
      {rattade.length === 0 && <p>Ingen kupong är rättad än.</p>}
      <ul className="mb-5">
        {rattade.map(({ vy }) => (
          <li key={vy.id}><Link href={`/kupong/${vy.ar}-${vy.vecka}`}>Vecka {vy.vecka} · {vy.spann}</Link> {vy.testdata && <Testmarke />}</li>
        ))}
      </ul>
      <p className="dampad">Arkivet med en egen sida för varje fråga är inte byggt än.</p>
    </InteAn>
  );
}
