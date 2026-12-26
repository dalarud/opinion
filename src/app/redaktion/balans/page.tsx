import type { Metadata } from "next";
import { Redmeny } from "@/components/redaktion/Redmeny";
import { Sidhuvud } from "@/components/Sidhuvud";
import { hamtaDb } from "@/db";
import { nu } from "@/lib/miljo";
import { hamtaBalans, type Balansrad } from "@/lib/redaktion";
import { kravRedaktor } from "@/lib/redaktor";

export const metadata: Metadata = { title: "Balans" };

function Tabell({ rubrik, rader }: { rubrik: string; rader: Balansrad[] }) {
  return (
    <table className="tabell">
      <caption>{rubrik}</caption>
      <thead><tr><th scope="col">Handlar om</th><th scope="col">Frågor</th><th scope="col">Löften</th><th scope="col">Summa</th></tr></thead>
      <tbody>{rader.map((r) => <tr key={r.namn}><th scope="row">{r.namn}</th><td>{r.fragor}</td><td>{r.loften}</td><td>{r.summa}</td></tr>)}</tbody>
    </table>
  );
}

export default async function Balans() {
  await kravRedaktor();
  const b = await hamtaBalans(await hamtaDb(), nu());
  return (
    <>
      <Sidhuvud rubrik="Balans" fakta="Senaste åtta veckorna, med utkast och kommande kuponger">
        {b.varningar.length > 0 ? <div role="note"><p className="font-medium">Tydlig slagsida</p>{b.varningar.map((v) => <p key={v}>{v}</p>)}</div> : <p>Ingen tydlig slagsida.</p>}
      </Sidhuvud>
      <Redmeny har="/redaktion/balans" />
      <div className="avsnitt"><Tabell rubrik="Regering och opposition" rader={b.sidor} /><Tabell rubrik="Partier" rader={b.partier} />
        <p className="fin">Bygger på vad du har valt på varje fråga och löfte. Varningen kommer vid minst sex poster, när ena sidan har mer än dubbelt så många eller ett parti står för mer än hälften.</p>
      </div>
    </>
  );
}
