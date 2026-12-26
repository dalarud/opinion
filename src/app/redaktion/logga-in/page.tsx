import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Formular } from "@/components/redaktion/Formular";
import { Sidhuvud } from "@/components/Sidhuvud";
import { MINSTA_LOSENORD } from "@/lib/inloggning";
import { arRedaktor, redaktionslosen } from "@/lib/redaktor";
import { loggaIn } from "../actions";

export const metadata: Metadata = { title: "Logga in" };

export default async function LoggaIn() {
  if (await arRedaktor()) redirect("/redaktion");
  const oppen = redaktionslosen() !== null;
  return (
    <>
      <Sidhuvud rubrik="Redaktionen" fakta="Här skapas kuponger, facit och löften" />
      <div className="avsnitt">
        {oppen ? (
          <Formular atgard={loggaIn} knapp="Logga in">
            <div className="redfalt"><label htmlFor="losenord">Lösenord</label><input id="losenord" name="losenord" type="password" autoComplete="current-password" required /></div>
            {!process.env.REDAKTION_LOSENORD && <p className="fin">Testläge på den egna datorn. Lösenordet är testa-redaktionen.</p>}
          </Formular>
        ) : <p>Redaktionen är stängd. Sätt miljövariabeln REDAKTION_LOSENORD till ett lösenord på minst {MINSTA_LOSENORD} tecken.</p>}
      </div>
    </>
  );
}
