import { z } from "zod";

/** Läser "109,50", "1 200" och "109.5". Tom sträng ger null. */
export function number(v: unknown): number | null {
  const s = String(v ?? "").replace(/[\s\u00a0]|kr$/g, "").replace(",", ".");
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}
const num = (what: string, max: number, scale = 1) =>
  z.preprocess(number, z.number({ error: `${what} måste vara ett tal` }).min(0, `${what} kan inte vara negativt`).max(max, `${what} är för stort`))
    .transform((n) => Math.round(n * scale));
const optNum = (what: string, max: number, scale = 1) =>
  z.preprocess(number, z.number({ error: `${what} måste vara ett tal` }).min(0, `${what} kan inte vara negativt`).max(max, `${what} är för stort`).nullable())
    .transform((n) => (n === null ? null : Math.round(n * scale)));
export const kronor = (what: string) => num(what, 100_000, 100);
export const optKronor = (what: string) => optNum(what, 100_000, 100);
/** Öre per kWh till milliöre. */
export const optEnergy = (what: string) => optNum(what, 2_000, 1000);
export const whole = (what: string, max: number) => num(what, max);
export const optWhole = (what: string, max: number) => optNum(what, max);
export const text = (what: string, max = 200) => z.string({ error: `Fyll i ${what}` }).trim().min(1, `Fyll i ${what}`).max(max, `${what} är för långt`)
  // Fångar kortnummer och personnummer som skrivits av misstag.
  .refine((s) => !/\d(?:[ -]?\d){11,}/.test(s), "Skriv aldrig kortnummer eller personnummer här");
export const optText = (max = 200) => z.string().trim().max(max).refine((s) => !/\d(?:[ -]?\d){12,}/.test(s), "Skriv aldrig kortnummer här").optional().default("");
export const optDate = z.preprocess((v) => (v ? v : null), z.iso.date("Ogiltigt datum").nullable()).transform((d) => (d ? new Date(d + "T00:00:00Z") : null));
export const date = z.iso.date("Fyll i ett datum").transform((d) => new Date(d + "T00:00:00Z"));
export const check = z.preprocess((v) => v === "on" || v === "true" || v === "ja" || v === true, z.boolean());
export const link = z.string().trim().max(1000).refine((s) => /^https?:\/\/[^\s]+$/.test(s), "Länken måste börja med https://");

export const contractSchema = z.object({
  category: z.enum(["el", "mobil"]),
  label: optText(40),
  provider: text("leverantör", 80),
  name: optText(120),
  feeOre: optKronor("Månadsavgift"),
  campaignFeeOre: optKronor("Kampanjavgift"),
  campaignUntil: optDate,
  newFeeOre: optKronor("Nytt pris"),
  newFeeFrom: optDate,
  energyType: z.enum(["spot", "fixed", "assigned"]).optional(),
  energyMilli: optEnergy("Öre per kWh"),
  campaignMilli: optEnergy("Öre per kWh i kampanjen"),
  bindingUntil: optDate,
  noticeDays: whole("Uppsägningstid", 365),
  exitFeeType: z.enum(["", "fixed", "remaining"]).optional().default(""),
  exitFeeOre: optKronor("Brytavgift"),
  unlimited: check,
  locked: check,
  dataGb: optNum("Surf", 10_000, 10).transform((n) => (n === null ? null : n / 10)),
}).superRefine((c, ctx) => {
  const bad = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
  if (c.category === "mobil") {
    if (c.feeOre === null) bad("feeOre", "Fyll i vad abonnemanget kostar per månad");
    if (!c.unlimited && c.dataGb === null) bad("dataGb", "Fyll i hur mycket surf du behöver, eller välj obegränsad");
  }
  if ((c.campaignFeeOre !== null || c.campaignMilli !== null) && !c.campaignUntil) bad("campaignUntil", "Fyll i när kampanjen slutar");
  if (c.newFeeOre !== null && !c.newFeeFrom) bad("newFeeFrom", "Fyll i när det nya priset börjar gälla");
  if (c.category === "el" && c.energyType === "fixed" && !c.bindingUntil) bad("bindingUntil", "Fyll i när det fasta priset slutar");
  if (c.exitFeeType === "fixed" && c.exitFeeOre === null) bad("exitFeeOre", "Fyll i brytavgiften");
}).transform(({ unlimited, energyType, exitFeeType, ...c }) => ({
  ...c,
  label: c.label || (c.category === "el" ? "El hemma" : "Mobil"),
  feeOre: c.feeOre ?? 0,
  dataGb: c.category === "mobil" && !unlimited ? c.dataGb : null,
  energyType: c.category !== "el" ? null : energyType === "fixed" ? "fixed" : "spot",
  assigned: energyType === "assigned",
  fixedUntil: c.category === "el" && energyType === "fixed" ? c.bindingUntil : null,
  exitFeeType: exitFeeType || null,
}));

export const offerSchema = z.object({
  category: z.enum(["el", "mobil"], { error: "Kategori måste vara el eller mobil" }),
  provider: text("leverantör", 80),
  name: text("namn", 120),
  feeOre: kronor("Månadsavgift"),
  campaignFeeOre: optKronor("Kampanjavgift"),
  campaignMonths: optWhole("Kampanjmånader", 60),
  energyType: z.preprocess((v) => ({ "rörligt": "spot", rorligt: "spot", fast: "fixed" })[String(v).toLowerCase()] ?? (v || null), z.enum(["spot", "fixed"]).nullable()),
  energyMilli: optEnergy("Öre per kWh"),
  campaignMilli: optEnergy("Öre per kWh i kampanjen"),
  bindingMonths: optWhole("Bindningstid", 60).transform((n) => n ?? 0),
  noticeDays: optWhole("Uppsägningstid", 365).transform((n) => n ?? 30),
  newCustomersOnly: check,
  quarantineMonths: optWhole("Karenstid", 120),
  validFrom: optDate,
  validUntil: optDate,
  dataGb: optNum("Surf", 10_000, 10).transform((n) => (n === null ? null : n / 10)),
  startFeeOre: optKronor("Startavgift").transform((n) => n ?? 0),
  welcomeBonusOre: optKronor("Välkomstbonus").transform((n) => n ?? 0),
  welcomeMinMonths: optWhole("Månader för bonus", 60).transform((n) => n ?? 0),
  commission: check,
  terms: optText(1500),
  url: link,
}).superRefine((o, ctx) => {
  const bad = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
  if (o.category === "el" && (!o.energyType || o.energyMilli === null)) bad("energyMilli", "El behöver eltyp och öre per kWh");
  if (o.energyType === "fixed" && !o.bindingMonths) bad("bindingMonths", "Fast pris behöver bindningstid");
  if ((o.campaignFeeOre !== null || o.campaignMilli !== null) !== (o.campaignMonths !== null)) bad("campaignMonths", "Kampanj behöver både pris och antal månader");
  if (o.validFrom && o.validUntil && o.validFrom > o.validUntil) bad("validUntil", "Slutdatum ligger före startdatum");
}).transform((o) => ({ ...o, energyType: o.category === "el" ? o.energyType : null, energyMilli: o.category === "el" ? o.energyMilli : null }));

export const cashbackSchema = z.object({
  site: text("cashbacksajt", 60), provider: text("leverantör", 80), category: z.enum(["el", "mobil"]),
  amountOre: kronor("Belopp"), newCustomersOnly: check, stackable: check,
  minActiveMonths: optWhole("Månader", 36).transform((n) => n ?? 0),
  approvalDays: optWhole("Dagar till godkännande", 400), claimDays: optWhole("Dagar för reklamation", 400),
  terms: optText(1500), url: link,
});

export const firstError = (e: z.ZodError) => e.issues[0]?.message ?? "Något är fel ifyllt";

// ---------- CSV ----------
export const CSV_COLUMNS: Record<string, string> = {
  kategori: "category", leverantor: "provider", namn: "name", manadsavgift: "feeOre", kampanjavgift: "campaignFeeOre", kampanjmanader: "campaignMonths",
  eltyp: "energyType", ore_per_kwh: "energyMilli", kampanj_ore_per_kwh: "campaignMilli", bindning_man: "bindingMonths", uppsagning_dagar: "noticeDays",
  nykund: "newCustomersOnly", karens_man: "quarantineMonths", galler_fran: "validFrom", galler_till: "validUntil", surf_gb: "dataGb",
  startavgift: "startFeeOre", valkomstbonus: "welcomeBonusOre", bonus_efter_man: "welcomeMinMonths", vi_far_provision: "commission", villkor: "terms", lank: "url",
};

export function parseCsv(input: string): string[][] {
  const s = input.replace(/^\ufeff/, "");
  const head = s.split(/\r?\n/, 1)[0];
  const sep = head.split(";").length >= head.split(",").length ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quoted) {
      if (ch === '"' && s[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === sep) { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && s[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += ch;
  }
  if (quoted) throw new Error("Ett citattecken saknas i filen");
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim()));
}

export type OfferInput = z.output<typeof offerSchema>;

/** Allt eller inget: ett fel stoppar hela filen, så att inget halvt importeras. */
export function offersFromCsv(csv: string): { offers: OfferInput[]; errors: string[] } {
  const [head = [], ...rows] = parseCsv(csv);
  const keys = head.map((h) => CSV_COLUMNS[h.trim().toLowerCase()]);
  const unknown = head.filter((_, i) => !keys[i]);
  if (unknown.length) return { offers: [], errors: [`Okänd kolumn: ${unknown.join(", ")}`] };
  const errors: string[] = [];
  const offers = rows.flatMap((r, i) => {
    const res = offerSchema.safeParse(Object.fromEntries(keys.map((k, j) => [k, r[j]?.trim() ?? ""])));
    if (res.success) return [res.data];
    errors.push(`Rad ${i + 2}: ${firstError(res.error)}`);
    return [];
  });
  if (!rows.length) errors.push("Filen har inga rader");
  return { offers, errors };
}
