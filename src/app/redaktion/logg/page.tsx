import type { Metadata } from "next";
import { Redmeny } from "@/components/redaktion/Redmeny";
import { Sidhuvud } from "@/components/Sidhuvud";
import { hamtaDb } from "@/db";
import { hamtaLogg } from "@/lib/redaktion";
import { kravRedaktor } from "@/lib/redaktor";
import { klockslag } from "@/lib/tid";

export const metadata: Metadata = { title: "Logg" };

export default async function Logg() {
  await kravRedaktor();
  const rader = await hamtaLogg(await hamtaDb());
  return (
    <>
      <Sidhuvud rubrik="Logg" fakta="De senaste 200 händelserna. Loggen går inte att ändra" />
      <Redmeny har="/redaktion/logg" />
      <ol>{rader.map((r) => (
        <li key={r.id} className="redpost"><p className="font-medium">{r.handelse}</p><p>{r.galler}</p><p className="fin">{klockslag(r.tid)}</p></li>
      ))}</ol>
      {rader.length === 0 && <p className="tomt">Inget har hänt än.</p>}
    </>
  );
}
