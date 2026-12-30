import Link from "next/link";
import { createImportKey, importUpload } from "@/app/actions";
import { Copy } from "@/components/client";
import { ActionForm, Field } from "@/components/form";
import { MANIFEST } from "@/import/script";
import { db } from "@/lib/db";
import { age, isoDate, shortDate } from "@/lib/format";
import { pageHousehold } from "@/lib/session";
export const metadata = { title: "Hämta avtal" };

export default async function Fetch() {
  const h = await pageHousehold();
  const mails = await db.importedMail.findMany({ where: { householdId: h.id }, orderBy: { receivedAt: "desc" }, take: 500 });
  const useful = mails.filter((m) => m.result);
  const last = mails.reduce<Date | null>((a, m) => (!a || m.createdAt > a ? m.createdAt : a), null);
  return (
    <div className="space-y-6">
      <div><h1>Hämta dina avtal</h1>
        <p className="mt-2">{last ? `Senast läst ${age(last)}. ${useful.length} mejl gav uppgifter.` : "Vi letar upp avtalen i din mejl, eller läser filer du laddar upp."}</p></div>

      <section className="card space-y-4">
        <h2>Från Gmail, varje dag</h2>
        <p>Ett litet skript i ditt eget Google-konto läser mejl från el- och mobilbolag och Refunder. Annan post läses inte. Skriptet mejlar dig när det finns ett bättre avtal eller något att göra.</p>
        {h.importHash && <p className="font-semibold text-brand">Ett skript är skapat. Skapar du ett nytt slutar det gamla att fungera.</p>}
        <ActionForm action={createImportKey} submit={h.importHash ? "Skapa nytt skript" : "Skapa mitt skript"} pending="Skapar …" quiet={!!h.importHash} />
        <details open={!h.importHash}><summary>Så lägger du in det, cirka tre minuter på dator</summary>
          <ol className="mt-2 list-decimal space-y-3 pl-6">
            <li>Öppna <a href="https://script.google.com/home/projects/create" target="_blank" rel="noopener noreferrer">ett nytt projekt i Google Apps Script</a>.</li>
            <li>Ersätt koden i fönstret med ditt skript.</li>
            <li>Öppna projektinställningarna (kugghjulet) och kryssa i att filen appsscript.json ska visas. Öppna filen och ersätt innehållet med den här texten.<div className="mt-2"><Copy text={MANIFEST} label="Kopiera inställningarna" /></div></li>
            <li>Gå tillbaka till skriptet. Välj funktionen <strong>start</strong> och tryck på Kör. Godkänn med ditt Google-konto. Google varnar för att appen inte är granskad, eftersom det är ditt eget skript.</li>
          </ol>
          <p className="mt-3 text-soft">Skriptet kan läsa din post men inte ändra eller radera den. Du stoppar det genom att ta bort projektet.</p>
        </details>
      </section>

      <section className="card space-y-4">
        <h2>Från en fil eller ett mejl</h2>
        <ActionForm action={importUpload} submit="Läs avtalet" pending="Läser …" clear>
          <Field id="files" label="Avtal eller orderbekräftelse (PDF)"><input id="files" name="files" type="file" accept="application/pdf,.pdf" multiple /></Field>
          <Field id="text" label="Eller klistra in texten från mejlet"><textarea id="text" name="text" rows={4} /></Field>
        </ActionForm>
        <p className="text-soft">Vi sparar pris, datum och villkor. Filen och texten sparas inte.</p>
      </section>

      {useful.length > 0 && (
        <details className="card"><summary>Det här har vi hittat ({useful.length})</summary>
          <ul className="mt-2 divide-y divide-line">{useful.map((m) => <li key={m.id} className="py-2"><span className="text-soft">{shortDate(isoDate(m.receivedAt))}</span><br />{m.result}</li>)}</ul>
        </details>
      )}
      <p><Link href="/" className="btn">Till översikten</Link></p>
    </div>
  );
}
