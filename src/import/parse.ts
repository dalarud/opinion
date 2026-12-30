import { createHash } from "node:crypto";
import { providerKey } from "@/lib/provider";

/** Tolkar mejl och avtal med fasta regler. Ingen språkmodell används, och inget gissas: det som inte står blir null. */
export type Mail = { id: string; from: string; subject: string; date: string; text: string; files: { name: string; text: string }[] };
export type Known = { name: string; category: "el" | "mobil" }[];

export type FoundContract = {
  kind: "avtal"; category: "el" | "mobil"; provider: string; name: string; label: string;
  feeOre: number | null; campaignFeeOre: number | null; campaignMonths: number | null; campaignUntil: string | null;
  energyType: "spot" | "fixed" | null; energyMilli: number | null; campaignMilli: number | null;
  startDate: string | null; bindingMonths: number | null; noticeDays: number | null; dataGb: number | null; unlimited: boolean;
  locked: boolean; ref: string | null; notes: string[];
};
export type Finding =
  | FoundContract
  | { kind: "byte"; provider: string; startDate: string }
  | { kind: "cashback"; site: string; provider: string; status: "REGISTRERAD" | "GODKAND" | "UTEBLIVEN"; amountOre: number; date: string }
  | { kind: "forbrukning"; annualKwh: number };

/** Bolag som bytt namn, skriver sig olika i mejl eller inte finns i prisunderlaget. */
const EXTRA: [RegExp, string, "el" | "mobil"][] = [
  [/\be\.on\b|\beon\.se\b/i, "E.ON", "el"], [/fortum/i, "Fortum", "el"], [/bixia/i, "Bixia", "el"], [/m[öo]lndal\s?energi/i, "Mölndal Energi", "el"],
  [/skellefte[åa] kraft|skekraft/i, "Skellefteå Kraft", "el"], [/dalakraft/i, "Dalakraft", "el"], [/vattenfall/i, "Vattenfall", "el"], [/\btibber\b/i, "Tibber", "el"],
  [/greenely/i, "Greenely", "el"], [/godel\b/i, "GodEl", "el"], [/g[öo]ta ?energi/i, "Göta Energi", "el"], [/telge ?energi/i, "Telge Energi", "el"], [/jamtkraft|jämtkraft/i, "Jämtkraft", "el"],
  [/comviq/i, "Comviq", "mobil"], [/hallon/i, "Hallon", "mobil"], [/\btelia\b/i, "Telia", "mobil"], [/tele2/i, "Tele2", "mobil"], [/telenor/i, "Telenor", "mobil"],
  [/\btre\.se\b|hi3g|@3\.se/i, "Tre", "mobil"], [/vimla/i, "Vimla", "mobil"], [/\bfello\b/i, "Fello", "mobil"], [/chilimobil/i, "Chilimobil", "mobil"], [/halebop/i, "Halebop", "mobil"],
];
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function findProvider(places: string[], known: Known): { name: string; category: "el" | "mobil" } | null {
  for (const place of places) {
    const x = EXTRA.find(([re]) => re.test(place));
    if (x) return known.find((k) => providerKey(k.name) === providerKey(x[1])) ?? { name: x[1], category: x[2] };
    const k = known.find((k) => k.name.length > 3 && new RegExp(`(^|[^a-zåäö])${esc(k.name)}($|[^a-zåäö])`, "i").test(place));
    if (k) return k;
  }
  return null;
}

const NUM = "(\\d{1,4}(?:[.,]\\d{1,2})?)";
const DATE = "(20\\d\\d-\\d\\d-\\d\\d)";
const n = (s: string) => Number(s.replace(",", "."));
const ore = (s: string) => Math.round(n(s) * 100);
const milli = (s: string) => Math.round(n(s) * 1000);
/** Text från rubriken och en bit framåt, utan datum så att 2026 aldrig läses som ett pris. */
const after = (t: string, label: RegExp, length = 90): string => {
  const m = label.exec(t);
  return m ? t.slice(m.index + m[0].length, m.index + m[0].length + length).replace(new RegExp(DATE, "g"), " ") : "";
};
const nextDay = (iso: string) => new Date(Date.parse(iso) + 86_400_000).toISOString().slice(0, 10);
const hash = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 24);

/** Tar bort markdown, osynliga tecken och dubbla blanksteg, men behåller radbrytningar. */
export const clean = (s: string) => s
  .replace(/[^\n{}]*\{[^{}]*\}/g, " ").replace(/&nbsp;|\u00a0/g, " ").replace(/&#42;/g, "*").replace(/&amp;/g, "&")
  .replace(/[\u034f\u200b-\u200f\ufeff\u00ad]/g, "").replace(/\u2212|\u2013/g, "-")
  .replace(/\]\((?:https?|mailto|tel):[^)]*\)/g, "] ").replace(/[|*#]/g, " ")
  .replace(/[ \t]+/g, " ").replace(/ ?\n[\s\n]*/g, "\n").trim();

const shared = (t: string) => {
  const notice = after(t, /uppsägningstid/i, 160).match(/(\d{1,3}) (dag|mån)/i);
  const ref = t.match(/(?:Referens|Ordernummer|Avtalsnummer)[: ]+([\w-]{5,60})/i);
  return { noticeDays: notice ? Number(notice[1]) * (notice[2].toLowerCase() === "dag" ? 1 : 30) : null, ref: ref ? hash(ref[1]) : null };
};

export function parseEl(raw: string, provider: string): FoundContract | null {
  // Villkorstexten längre ner nämner alla avtalsformer och ska inte läsas.
  const t = clean(raw).slice(0, 7000);
  if (!/avtalsbekräftelse|ditt (?:nya )?elavtal|din beställning|elavtal som tecknades/i.test(t)) return null;
  const notes: string[] = [];
  const form = after(t, /avtals(?:form|alternativ|typ)\s*:?/i, 60);
  const kind = (s: string) => /fast(?:\s+el)?pris|bundet pris/i.test(s) ? "Fast pris" : /kvart/i.test(s) ? "Kvartspris" : /tim(?:pris|me)/i.test(s) ? "Timpris" : /rörlig|månadspris/i.test(s) ? "Rörligt pris" : null;
  const name = kind(form) ?? (/\b(kvartspris)\s+\d/i.test(t) ? "Kvartspris" : kind(t.match(/^(?:rörligt|fast|kvart|tim|\w+ elfond)[^\n]{0,30}/im)?.[0] ?? "") ?? kind(t));
  if (!name) return null;
  const fixed = name === "Fast pris";

  const fees = [...t.matchAll(new RegExp(`(?:kvartspris|rörligt pris|timpris) (\\d{1,3}[.,]\\d\\d)$`, "gim"))].map((m) => ore(m[1]));
  const feeText = after(t, /(?<!rabatt )(?:månadsavgift|förvaltningsavgift|fast avgift)/i, 110).match(new RegExp(`${NUM} ?kr`));
  const feeOre = feeText ? ore(feeText[1]) : fees.length ? Math.max(...fees) : null;
  if (feeOre === null && !new RegExp(DATE).test(t)) return null;

  // Påslaget är summan av de avgifter per kWh som kommer utöver spotpriset.
  const part = (label: RegExp) => after(t, label, 60).match(new RegExp(`${NUM} ?öre`));
  const parts = [part(/(?:fasta? )?påslag:?/i), part(/rörliga? kostnad(?:er)?:?/i), part(/elcertifikat:/i)].filter((x) => !!x);
  const vat = /^moms: ?\d/im.test(t) ? 1.25 : 1;
  const own = after(t, /(?:elpris|ditt pris|pris):/i, 40).match(new RegExp(`${NUM} ?öre`));
  let energyMilli = fixed ? (own ? milli(own[1]) : null) : parts.length ? Math.round(parts.reduce((a, m) => a + milli(m![1]), 0) * vat) : null;
  if (!fixed && energyMilli === null) notes.push("Påslaget stod inte i avtalet.");
  if (fixed) notes.push("Kontrollera när det fasta priset slutar.");

  let campaignFeeOre: number | null = null, campaignMonths: number | null = null, campaignUntil: string | null = null, campaignMilli: number | null = null;
  const off = (kr: number) => Math.max(0, (feeOre ?? 0) - kr);
  let m: RegExpMatchArray | null;
  if ((m = t.match(/rabatt månadsavgift (\d{1,3}) ?% i (\d{1,2}) mån/i))) { campaignFeeOre = off(Math.round(((feeOre ?? 0) * Number(m[1])) / 100)); campaignMonths = Number(m[2]); }
  else if ((m = t.match(new RegExp(`rabatt månadsavgift:? ${DATE} ?- ?${DATE} -${NUM} kr`, "i")))) { campaignFeeOre = off(ore(m[3])); campaignUntil = nextDay(m[2]); }
  else if ((m = t.match(new RegExp(`rabatt månadsavgift \\((\\d{1,2}) mån\\)[\\s\\S]{0,220}?-${NUM} kr`, "i")))) { campaignFeeOre = off(ore(m[2])); campaignMonths = Number(m[1]); }
  else if (/rabatt/i.test(t) && (m = t.match(new RegExp(`${NUM} kr/mån i (\\d{1,2}) månader`, "i")))) { campaignFeeOre = off(ore(m[1])); campaignMonths = Number(m[2]); }
  const less = (x: string) => Math.max(0, (energyMilli ?? 0) - milli(x));
  if (energyMilli !== null && !fixed) {
    if ((m = t.match(new RegExp(`rabatt påslag:? ${DATE} ?- ?${DATE} -${NUM} öre`, "i")))) { campaignMilli = less(m[3]); campaignUntil ??= nextDay(m[2]); }
    else if ((m = t.match(new RegExp(`rabatt elpris \\((\\d{1,2}) mån\\)[\\s\\S]{0,220}?-${NUM} öre`, "i")))) { campaignMilli = less(m[2]); campaignMonths ??= Number(m[1]); }
  }
  const start = t.match(new RegExp(`${DATE} ?-{1,2} ?(?:löpande|obundet|tills ?vidare)`, "i"))
    ?? t.match(new RegExp(`(?:avtalsstart|leveransperiod|avtalstid|avtalsperiod|startdatum(?! för))\\s*:?[^\\d]{0,60}${DATE}`, "i"))
    ?? t.match(new RegExp(`(?:startar|fr\\.? ?o\\.? ?m\\.?|från och med) ${DATE}`, "i"));
  const binding = t.match(/bindningstid:? (\d{1,2}) (mån|år)/i);
  return {
    kind: "avtal", category: "el", provider, name, label: "El hemma", feeOre, campaignFeeOre, campaignMonths, campaignUntil,
    energyType: fixed ? "fixed" : "spot", energyMilli, campaignMilli, startDate: start?.[1] ?? null,
    bindingMonths: binding ? Number(binding[1]) * (binding[2].toLowerCase() === "år" ? 12 : 1) : null,
    dataGb: null, unlimited: false, locked: false, notes, ...shared(t),
  };
}

/** EU:s avtalssammanfattning ser likadan ut hos alla operatörer. */
export function parseSummary(raw: string, provider: string): FoundContract | null {
  const t = clean(raw);
  if (!/^avtalssammanfattning$/im.test(t)) return null;
  const at = t.search(/^(?:\d\.? )?pris(?:er)?$/im);
  const section = at < 0 ? "" : t.slice(at, at + 700);
  const price = section.match(new RegExp(`${NUM} ?kr ?/ ?mån`, "i"));
  if (!price) return null;
  const deal = section.match(new RegExp(`${NUM} ?kr ?/ ?mån[^\\n]{0,20}? i (\\d{1,2}) mån[^\\n]{0,30}?därefter ${NUM} ?kr`, "i"));
  const name = t.match(/^tjänst(?:er)?\n[•\-\s]*([^\n]{2,80})/im)?.[1].trim() ?? "";
  // Bredband och tv använder samma mall men jämförs inte här.
  if (/bredband|fiber|\btv\b/i.test(name)) return null;
  const gb = t.match(/surf(?:mängd)?[^\n\d]{0,20}(\d{1,4}(?:[.,]\d)?) ?GB/i) ?? name.match(/(\d{1,4}) ?GB/i);
  const unlimited = !gb && /obegränsad surf|fri surf|surf(?:mängd)?:? obegränsad/i.test(t);
  const watch = /klocka|watch/i.test(name);
  const binding = t.match(/bindningstid[^.\n\d]{0,30}(\d{1,2}) mån/i) ?? t.match(/(\d{1,2}) månaders? bindningstid/i);
  const s = shared(t);
  return {
    kind: "avtal", category: "mobil", provider, name, label: watch ? "Barnklocka" : "Mobil",
    feeOre: ore(deal ? deal[3] : price[1]), campaignFeeOre: deal ? ore(deal[1]) : null, campaignMonths: deal ? Number(deal[2]) : null, campaignUntil: null,
    energyType: null, energyMilli: null, campaignMilli: null, startDate: t.match(new RegExp(`datum:? ${DATE}`, "i"))?.[1] ?? null,
    bindingMonths: binding ? Number(binding[1]) : null, dataGb: gb ? n(gb[1]) : null, unlimited, locked: watch,
    notes: gb || unlimited ? [] : ["Surfmängden stod inte i avtalet."], ...s, noticeDays: s.noticeDays ?? 30,
  };
}

/** Orderbekräftelse från Comviq och Tele2. Avbetalning på telefon räknas inte in. */
export function parseTele2Order(raw: string, provider: string): FoundContract | null {
  const t = clean(raw);
  const m = t.match(new RegExp(`Mobilabonnemang ([^\\n]{0,90})\\n(?:[^\\n]*\\n){0,3}?[^\\n]*?Pris/mån ${NUM} kr/mån(?: ${NUM} kr/mån)?`, "i"));
  if (!m) return null;
  const sizes = [...m[1].matchAll(/(\d{1,4}) GB/g)].map((x) => Number(x[1]));
  const rest = t.slice(m.index! + m[0].length, m.index! + m[0].length + 120);
  const binding = rest.match(/Bindningstid (\d{1,2}) mån/i);
  const now = ore(m[2]);
  // "Därefter" i summeringen gäller hela ordern när avbetalningen är klar.
  const later = t.match(new RegExp(`Därefter\\n(?:[^\\n]*\\n)?[^\\n]*?${NUM} kr/mån ${NUM} kr/mån`, "i"));
  const list = m[3] ? ore(m[3]) : now, end = later ? ore(later[2]) : null;
  const usual = end !== null && end > now ? Math.min(end, list) : list;
  const notes = end !== null && end !== list && usual > now ? [`Bekräftelsen nämner både ${end / 100} och ${list / 100} kr efter rabatten. Vi räknar med ${usual / 100} kr.`] : [];
  return {
    kind: "avtal", category: "mobil", provider, name: sizes.length ? `${Math.max(...sizes)} GB` : "Obegränsad surf", label: "Mobil",
    feeOre: usual, campaignFeeOre: usual > now ? now : null, campaignMonths: usual > now ? Number(binding?.[1] ?? 12) : null, campaignUntil: null,
    energyType: null, energyMilli: null, campaignMilli: null, startDate: null, bindingMonths: binding ? Number(binding[1]) : null,
    dataGb: sizes.length ? Math.max(...sizes) : null, unlimited: !sizes.length && /obegränsa/i.test(m[1]), locked: false, notes, ...shared(t), noticeDays: 30,
  };
}

export function parseMail(mail: Mail, known: Known): Finding[] {
  const body = clean(mail.text);
  const out: Finding[] = [];

  if (/refunder|cashbackkompaniet|letyshops/i.test(mail.from)) {
    const status = /registrera/i.test(mail.subject) ? "REGISTRERAD" : /godkän/i.test(mail.subject) ? "GODKAND" : /neka|avslag|avvisa/i.test(mail.subject) ? "UTEBLIVEN" : null;
    const site = /refunder/i.test(mail.from) ? "Refunder" : "Cashbackkompaniet";
    const add = (shop: string, amount: string, date = mail.date) => {
      const p = findProvider([shop], known);
      if (status && p) out.push({ kind: "cashback", site, provider: p.name, status, amountOre: ore(amount.replace(/ /g, "")), date });
    };
    const AMOUNT = "(\\d[\\d ]*(?:[.,]\\d\\d)?) kr";
    // Tre format: ett köp, en sammanställning av flera, och köp som du själv har anmält.
    const one = body.match(new RegExp(`Butik\\n([^\\n]{2,60})\\n[\\s\\S]{0,20}?Cashback\\n${AMOUNT}`));
    const own = body.match(new RegExp(`köp du gjorde hos (.{2,60}?) vilket[\\s\\S]{0,60}?${AMOUNT}`));
    if (one) add(one[1], one[2]);
    else if (own) add(own[1], own[2]);
    else for (const m of body.matchAll(new RegExp(`^ ?(.{2,60}?) ${DATE} ${AMOUNT}`, "gm"))) add(m[1], m[3], status === "REGISTRERAD" ? m[2] : mail.date);
    return out;
  }

  const texts = [mail.text, ...mail.files.filter((f) => !/villkor|ångerblankett|prislist/i.test(f.name) || /sammanfattning|bekräftelse/i.test(f.name)).map((f) => f.text)].filter(Boolean);
  for (const text of texts) {
    const t = clean(text);
    // Elnätsbolagets besked är det säkraste datumet för när ett byte sker.
    if (/val av (?:elleverantör|leverantör)/i.test(t)) {
      const to = t.match(/Din elleverantör: ([^\n]+)/i), when = t.match(new RegExp(`fr\\.? ?o\\.? ?m\\.? ${DATE}`, "i"));
      const p = to && findProvider([to[1]], known);
      if (to && when) out.push({ kind: "byte", provider: p?.name ?? to[1].replace(/ AB$/, "").trim(), startDate: when[1] });
      continue;
    }
    const kwh = t.match(/årsförbrukning[^\d\n]{0,30}(\d[\d ]{2,6}) ?kWh/i);
    if (kwh) out.push({ kind: "forbrukning", annualKwh: Number(kwh[1].replace(/ /g, "")) });
    const p = findProvider([mail.from, mail.subject, t.slice(0, 3000)], known);
    if (!p) continue;
    const c = p.category === "el" ? parseEl(text, p.name) : parseSummary(text, p.name) ?? parseTele2Order(text, p.name);
    if (c) out.push(c);
  }
  // Mejl och bilaga beskriver samma avtal. Slå ihop dem, bilagan väger tyngst.
  const contracts = out.filter((x): x is FoundContract => x.kind === "avtal");
  if (contracts.length < 2) return out;
  const merged = contracts.reduce((a, b) => mergeContract(a, b));
  return [...out.filter((x) => x.kind !== "avtal"), merged];
}

/** Nyare uppgifter vinner, men tomma fält skriver aldrig över kända. */
export function mergeContract(a: FoundContract, b: FoundContract): FoundContract {
  const out = { ...a } as Record<string, unknown>;
  for (const [k, v] of Object.entries(b)) if (v !== null && v !== "" && v !== false && !(Array.isArray(v) && !v.length)) out[k] = v;
  const c = out as FoundContract;
  c.notes = [...new Set([...a.notes, ...b.notes])].filter((x) => !(x.startsWith("Påslaget") && c.energyMilli !== null));
  return c;
}

