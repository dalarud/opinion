import { redirect } from "next/navigation";
import { createHousehold } from "@/app/actions";
import { ActionForm, Check, Input, Select } from "@/components/form";
import { db } from "@/lib/db";
import { requireLogin } from "@/lib/session";
export const metadata = { title: "Kom igång" };
export default async function Start() {
  await requireLogin();
  if (await db.household.findFirst()) redirect("/");
  return (
    <div className="space-y-6">
      <div><h1>Fyra frågor, sedan hämtar vi avtalen</h1><p className="mt-2">Allt går att ändra senare.</p></div>
      <ActionForm action={createHousehold} submit="Fortsätt" className="space-y-5">
        <Select name="zone" label="Var bor du?" defaultValue="" options={[
          ["", "Välj elområde"], ["SE1", "Norra Norrland (SE1)"], ["SE2", "Södra Norrland (SE2)"], ["SE3", "Stockholm, Göteborg, Jönköping (SE3)"], ["SE4", "Malmö, Växjö, Kalmar (SE4)"]]} />
        <Select name="home" label="Hur bor du?" defaultValue="" options={[["", "Välj"], ["villa", "Hus som värms med el"], ["hus", "Hus med annan värme"], ["lagenhet", "Lägenhet"]]} />
        <Input name="annualKwh" label="El per år" suffix="kWh, om du vet" inputMode="numeric" hint="Står på fakturan från elnätet. Lämna tomt, så börjar vi med ett antagande." />
        <Check name="refunder" label="Jag är medlem hos Refunder" hint="Då räknar vi med deras cashback." />
      </ActionForm>
    </div>
  );
}
