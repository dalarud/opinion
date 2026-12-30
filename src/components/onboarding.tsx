"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { createHousehold } from "@/app/actions";
import { contractSchema, firstError } from "@/lib/input";
import { ContractFields } from "./contract-fields";
import { Check, Input, Money, Select } from "./form";

const STEPS = ["Hemmet", "Elavtal", "Mobil", "Bonus", "Läge"];
export const MODES = [
  ["MAXA", "Maxa", "Jag byter gärna ofta. Visa allt som ger minst 100 kr per byte."],
  ["LAGOM", "Lagom", "Få byten. Bara när vinsten är över min gräns, och högst två per år."],
  ["TRYGG", "Trygg", "Varna mig för höjningar och avtal som löper ut. Byt bara när vinsten är säker."],
] as const;

export function Onboarding() {
  const [step, setStep] = useState(0);
  const [phones, setPhones] = useState([0]);
  const [past, setPast] = useState([0]);
  const [hasEl, setHasEl] = useState(true);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const root = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    heading.current?.focus();
    window.scrollTo(0, 0);
  }, [step]);

  const read = (selector: string) =>
    [...root.current!.querySelectorAll<HTMLElement>(selector)].map((el) => {
      const out: Record<string, unknown> = {};
      el.querySelectorAll<HTMLInputElement | HTMLSelectElement>("input, select").forEach((i) => {
        if (!i.name) return;
        if (i instanceof HTMLInputElement && i.type === "checkbox") out[i.name] = i.checked;
        else if (i instanceof HTMLInputElement && i.type === "radio") { if (i.checked) out[i.name] = i.value; }
        else out[i.name] = i.value;
      });
      return out;
    });
  const phonesFilled = () => read("[data-phone]").filter((p) => p.provider || p.feeOre);

  function problem(): string {
    if (step === 0) {
      const u = read("[data-usage]")[0];
      if (!u.zone) return "Välj elområde";
      if (!(Number(String(u.annualKwh).replace(/\s/g, "")) >= 100)) return "Fyll i årsförbrukningen, minst 100 kWh";
    }
    const list = step === 1 && hasEl ? read("[data-el]") : step === 2 ? phonesFilled() : [];
    for (const c of list) {
      const r = contractSchema.safeParse(c);
      if (!r.success) return firstError(r.error);
    }
    if (step === 2 && !hasEl && !phonesFilled().length) return "Lägg in minst ett avtal";
    return "";
  }

  function next() {
    const p = problem();
    setError(p);
    if (p) return;
    if (step < STEPS.length - 1) return setStep(step + 1);
    const bonus = read("[data-bonus]")[0];
    const payload = {
      usage: read("[data-usage]")[0], ...read("[data-mode]")[0],
      contracts: [...(hasEl ? read("[data-el]") : []), ...phonesFilled()],
      history: read("[data-past]").filter((x) => x.provider),
      cards: bonus.cardName ? [{ name: bonus.cardName, percent: bonus.cardPercent }] : [],
      cashbackSites: bonus.refunder ? ["Refunder"] : [],
    };
    const form = new FormData();
    form.set("payload", JSON.stringify(payload));
    start(async () => {
      const r = await createHousehold({}, form);
      if (r?.error) setError(r.error);
    });
  }

  const show = (i: number) => (step === i ? "" : "hidden");
  return (
    <div ref={root}>
      <p className="font-semibold text-soft">Steg {step + 1} av {STEPS.length}</p>
      <div className="mt-1 mb-6 flex gap-1.5" aria-hidden="true">
        {STEPS.map((s, i) => <span key={s} className={`h-1.5 flex-1 rounded-full ${i <= step ? "bg-brand" : "bg-line"}`} />)}
      </div>
      <h1 ref={heading} tabIndex={-1} className="mb-5 outline-none">
        {["Var bor du och hur mycket el går åt?", "Ditt elavtal", "Era mobilabonnemang", "Bonusar och tidigare bolag", "Hur vill du att vi letar?"][step]}
      </h1>
      <form noValidate onSubmit={(e) => { e.preventDefault(); next(); }}>
        <div data-usage className={`space-y-4 ${show(0)}`}>
          <Select name="zone" label="Elområde" defaultValue="" hint="Står på elfakturan. Städerna hjälper dig att välja."
            options={[["", "Välj"], ["SE1", "SE1, Luleå och norra Norrland"], ["SE2", "SE2, Sundsvall och södra Norrland"], ["SE3", "SE3, Stockholm, Göteborg och Svealand"], ["SE4", "SE4, Malmö, Växjö och Kalmar"]]} />
          <Input name="annualKwh" label="Årsförbrukning" suffix="kWh" inputMode="numeric" hint="Står på elnätsfakturan. En lägenhet drar ofta runt 2 000. En villa med elvärme drar ofta 15 000 eller mer." />
          <Check name="electricHeating" label="Huset värms med el" hint="Då räknar vi med att mer el går åt på vintern." />
        </div>
        <div className={show(1)}>
          <Check name="hasEl" label="Jag har ett eget elavtal" checked={hasEl} onChange={(e) => setHasEl(e.target.checked)} />
          {hasEl && <div data-el className="mt-3"><ContractFields category="el" prefix="el-" brief /></div>}
        </div>
        <div className={`space-y-6 ${show(2)}`}>
          {phones.map((id, i) => (
            <section key={id} data-phone className="card" aria-label={`Abonnemang ${i + 1}`}>
              <ContractFields category="mobil" prefix={`m${id}-`} brief values={{ label: i ? `Mobil ${i + 1}` : "Min mobil" }} />
              {phones.length > 1 && <button type="button" className="btn-quiet mt-4" onClick={() => setPhones(phones.filter((x) => x !== id))}>Ta bort abonnemang {i + 1}</button>}
            </section>
          ))}
          <button type="button" className="btn-quiet" onClick={() => setPhones([...phones, Math.max(...phones) + 1])}>Lägg till ett abonnemang</button>
          <p className="text-soft">Lämna fälten tomma om du inte vill jämföra mobil.</p>
        </div>
        <div className={`space-y-6 ${show(3)}`}>
          <div data-bonus className="space-y-4">
            <Check name="refunder" label="Jag är medlem hos Refunder" hint="Vi räknar bara med cashback från sajter där du är medlem. Fler kan läggas till senare." />
            <Input name="cardName" label="Kort som ger bonus" hint="Bara namnet på kortet. Skriv aldrig kortnumret." />
            <Input name="cardPercent" label="Bonus på köp" suffix="%" inputMode="decimal" />
          </div>
          <fieldset className="space-y-4">
            <legend className="font-semibold">Bolag du har lämnat de senaste åren</legend>
            <p className="text-soft">Många kampanjer gäller bara nya kunder. Därför behöver vi veta var du har varit kund.</p>
            {past.map((id) => (
              <div key={id} data-past className="grid gap-3 sm:grid-cols-2">
                <Input prefix={`p${id}-`} name="provider" label="Bolag" />
                <Input prefix={`p${id}-`} name="endedAt" type="date" label="Slutade ungefär" />
              </div>
            ))}
            <button type="button" className="btn-quiet" onClick={() => setPast([...past, past.length])}>Lägg till ett bolag</button>
          </fieldset>
        </div>
        <div data-mode className={`space-y-5 ${show(4)}`}>
          <fieldset className="space-y-3">
            <legend className="sr-only">Läge</legend>
            {MODES.map(([v, t, d]) => (
              <label key={v} className="card flex cursor-pointer gap-3 has-checked:border-brand has-checked:bg-mint">
                <input type="radio" name="mode" value={v} defaultChecked={v === "MAXA"} className="mt-0.5" />
                <span><span className="block font-bold">{t}</span>{d}</span>
              </label>
            ))}
          </fieldset>
          <Money name="minGainOre" label="Minsta vinst för att byta" defaultValue="500" hint="Används i Lagom och Trygg." />
        </div>
        <div aria-live="polite">{error && <p className="mt-5 rounded-md bg-bad-bg px-3 py-2 font-medium text-bad">{error}</p>}</div>
        <div className="mt-6 flex gap-3">
          {step > 0 && <button type="button" className="btn-quiet" onClick={() => { setError(""); setStep(step - 1); }}>Tillbaka</button>}
          <button className="btn" disabled={pending}>{pending ? "Sparar …" : step < 4 ? "Nästa" : "Visa min plan"}</button>
        </div>
      </form>
    </div>
  );
}
