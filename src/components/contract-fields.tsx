"use client";
import { useState } from "react";
import { Check, Input, Money, Select } from "./form";

export type ContractValues = Record<string, string | boolean | undefined>;
export const NOTICE: [string, string][] = [["0", "Ingen"], ["14", "14 dagar"], ["30", "1 månad"], ["60", "2 månader"], ["90", "3 månader"]];

/** Fälten för ett avtal. Används i starten och på sidan Avtal. */
export function ContractFields({ category, values: v = {}, prefix = "", brief }: { category: "el" | "mobil"; values?: ContractValues; prefix?: string; brief?: boolean }) {
  const [type, setType] = useState(String(v.energyType ?? "spot"));
  const [unlimited, setUnlimited] = useState(!!v.unlimited);
  const s = (k: string) => (v[k] === undefined ? "" : String(v[k]));
  const p = { prefix };
  const notice = NOTICE.some(([d]) => d === s("noticeDays")) || !s("noticeDays") ? NOTICE : [...NOTICE, [s("noticeDays"), `${s("noticeDays")} dagar`] as [string, string]];
  return (
    <div className="space-y-4">
      <input type="hidden" name="category" value={category} />
      {category === "mobil" && <Input {...p} name="label" label="Vems nummer?" hint="Till exempel Min mobil. Skriv inte telefonnumret." defaultValue={s("label") || "Min mobil"} />}
      <Input {...p} name="provider" label={category === "el" ? "Elbolag" : "Operatör"} defaultValue={s("provider")} list={prefix + category + "-list"} />
      {category === "mobil" && (
        <datalist id={prefix + "mobil-list"}>{["Telia", "Halebop", "Fello", "Tele2", "Comviq", "Telenor", "Vimla", "Tre", "Hallon", "Chilimobil"].map((x) => <option key={x} value={x} />)}</datalist>
      )}
      {category === "el" ? (
        <>
          <Select {...p} name="energyType" label="Typ av elavtal" value={type} onChange={(e) => setType(e.target.value)}
            options={[["spot", "Rörligt pris (månad, timme eller kvart)"], ["fixed", "Fast pris"], ["assigned", "Anvisat avtal, jag har aldrig valt"]]} />
          <Money {...p} name="energyMilli" suffix="öre per kWh, med moms" label={type === "fixed" ? "Fast elpris" : "Påslag"} defaultValue={s("energyMilli")}
            hint={type === "fixed" ? "Står på fakturan från elbolaget." : "Alla rörliga avgifter utöver spotpriset. Vet du inte? Lämna tomt, så hämtar vi bolagets vanliga pris."} />
          <Money {...p} name="feeOre" label="Månadsavgift" defaultValue={s("feeOre")} hint="Bara elhandeln, inte elnätet." />
        </>
      ) : (
        <>
          <Money {...p} name="feeOre" label="Ordinarie pris per månad" defaultValue={s("feeOre")} hint="Utan avbetalning på telefon." />
          <Check name="unlimited" label="Behöver obegränsad surf" checked={unlimited} onChange={(e) => setUnlimited(e.target.checked)} />
          {!unlimited && <Input {...p} name="dataGb" suffix="GB per månad" label="Surf du behöver" inputMode="decimal" defaultValue={s("dataGb")} hint="Det du faktiskt använder, inte det du betalar för." />}
        </>
      )}
      <Input {...p} name="bindingUntil" type="date" label={type === "fixed" && category === "el" ? "Fast pris och bindning gäller till" : "Bundet till"} defaultValue={s("bindingUntil")} hint={type === "fixed" && category === "el" ? undefined : "Lämna tomt om avtalet inte har bindningstid."} />
      <Select {...p} name="noticeDays" label="Uppsägningstid" defaultValue={s("noticeDays") || (category === "el" ? "14" : "30")} options={notice} />
      <details open={!brief && !!(s("campaignFeeOre") || s("campaignMilli") || s("newFeeOre"))}>
        <summary>Har du rabatt just nu, eller ska priset ändras?</summary>
        <div className="mt-3 space-y-4 border-l-4 border-mint pl-4">
          <Money {...p} name="campaignFeeOre" label="Rabatterat pris per månad" defaultValue={s("campaignFeeOre")} />
          {category === "el" && <Money {...p} name="campaignMilli" suffix="öre per kWh" label="Rabatterat påslag" defaultValue={s("campaignMilli")} />}
          <Input {...p} name="campaignUntil" type="date" label="Rabatten slutar" defaultValue={s("campaignUntil")} />
          <Money {...p} name="newFeeOre" label="Nytt pris per månad efter ändring" defaultValue={s("newFeeOre")} />
          <Input {...p} name="newFeeFrom" type="date" label="Det nya priset gäller från" defaultValue={s("newFeeFrom")} />
        </div>
      </details>
      <details open={!brief && !!s("exitFeeType")}>
        <summary>Vet du vad det kostar att lämna i förtid?</summary>
        <div className="mt-3 space-y-4 border-l-4 border-mint pl-4">
          <Select {...p} name="exitFeeType" label="Avgift under bindningstiden" defaultValue={s("exitFeeType")}
            options={[["", "Vet inte. Föreslå byte först efter bindningen"], ["remaining", "Resterande månadsavgifter"], ["fixed", "Ett fast belopp"]]} />
          <Money {...p} name="exitFeeOre" label="Fast belopp" defaultValue={s("exitFeeOre")} />
        </div>
      </details>
      <Check name="locked" label="Jämför inte det här avtalet" hint="Till exempel för en barnklocka eller ett avtal du vill behålla." defaultChecked={!!v.locked} />
    </div>
  );
}
