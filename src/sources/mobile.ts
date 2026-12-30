import { get, text } from "./http";
import type { FoundOffer, OfferSource, SourceResult } from "./types";

const ore = (kr: string) => Math.round(Number(kr.replace(/[\s.]/g, "").replace(",", ".")) * 100);
const MONTHS = ["januari", "februari", "mars", "april", "maj", "juni", "juli", "augusti", "september", "oktober", "november", "december"];

/** "gäller t.o.m. 18 januari" → datum. Året väljs så att datumet ligger framåt. */
export function untilDate(t: string, today: string): string | null {
  const m = t.match(/gäller\s+(?:t\.?\s*o\.?\s*m\.?|till och med)\s+(\d{1,2})\s+([a-zåäö]+)/i);
  const month = m ? MONTHS.indexOf(m[2].toLowerCase()) : -1;
  if (!m || month < 0) return null;
  const at = (y: number) => `${y}-${String(month + 1).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  const year = Number(today.slice(0, 4));
  const d = at(year);
  const daysAgo = (Date.parse(today) - Date.parse(d)) / 86_400_000;
  return daysAgo > 60 ? at(year + 1) : d;
}

const plan = (o: Partial<FoundOffer> & Pick<FoundOffer, "externalId" | "provider" | "name" | "feeOre" | "url">): FoundOffer => ({
  category: "mobil", bindingMonths: 0, noticeDays: 30, newCustomersOnly: true, terms: "", dataGb: null, ...o,
});

export function parseHallon(html: string): FoundOffer[] {
  const out: FoundOffer[] = [];
  const re = /(\d+) GB (?:\d+ GB extra surfpott )?(\d+) kr\/mån(?: i (\d+) mån ?, därefter (\d+) kr\/mån)? Beställ/g;
  for (const m of text(html).matchAll(re))
    out.push(plan({
      externalId: `${m[1]}gb`, provider: "Hallon", name: `${m[1]} GB`, dataGb: Number(m[1]),
      feeOre: ore(m[4] ?? m[2]), campaignFeeOre: m[4] ? ore(m[2]) : null, campaignMonths: m[3] ? Number(m[3]) : null,
      terms: "Erbjudandet gäller vid köp av nytt abonnemang.", url: "https://www.hallon.se/mobilabonnemang",
    }));
  return out;
}

/** Comviq och Tele2 har samma sorts sida. */
export function parseTele2Family(html: string, provider: string, url: string, today: string): FoundOffer[] {
  const until = untilDate(text(html), today);
  const cards = html.split('data-testid="mobile-subscription-card"').slice(1);
  return cards.flatMap((card, i) => {
    const t = text("<" + card.slice(0, 9000)).split("<div")[0];
    const data = t.match(/Nu : (?:(\d+) GB|(Obegränsad)( \. Max)?)/);
    const price = t.match(/Tidigare : ([\d ]+) kr\/mån \. Nu : ([\d ]+) kr\/mån(?: i (\d+) mån)?/);
    const plain = t.match(/([\d ]+) kr\/mån/);
    const binding = t.match(/(\d+) mån bindningstid/);
    if (!data || !plain || (!binding && !/Ingen bindningstid/.test(t))) return [];
    const campaign = price && price[3] ? price : null;
    if (price && !campaign) return []; // rabatt utan angiven längd går inte att räkna på
    const size = data[2] ? `Obegränsad${data[3] ? " Max" : ""}` : `${data[1]} GB`;
    const b = binding ? Number(binding[1]) : 0;
    return [plan({
      externalId: `${size}-${b}`.replace(/\s/g, "").toLowerCase() + (cards.length > 9 ? `-${i}` : ""), provider,
      name: `${size}, ${b ? b + " mån bindning" : "ingen bindning"}`, dataGb: data[1] ? Number(data[1]) : null,
      feeOre: ore(campaign ? campaign[1] : plain[1]), campaignFeeOre: campaign ? ore(campaign[2]) : null,
      campaignMonths: campaign ? Number(campaign[3]) : null, campaignUntil: until, bindingMonths: b,
      terms: "Kampanjen gäller nya kunder." + (until ? ` Gäller till och med ${until}.` : ""), url,
    })];
  });
}

export function parseTelia(html: string): FoundOffer[] {
  const t = text(html);
  const start = t.search(/Visar \d+ abonnemang/);
  if (start < 0) return [];
  const url = "https://www.telia.se/mobilabonnemang";
  const seen = new Set<string>();
  return t.slice(start).split("Välj abonnemang").flatMap((s) => {
    const title = s.match(/Mobilabonnemang ((?:Obegränsad(?: Plus)?|\d+ GB)(?: [A-Z][\w+ ,&]*?)?) (?=Surfa|\d+ GB surf)/);
    if (!title || /Ungdom|Extra användare|Familjeabonnemang/.test(s)) return [];
    const now = s.match(/(?<!Ordinarie )Pris: ([\d ]+) kr\/mån/);
    const was = s.match(/Ordinarie pris: ([\d ]+) kr\/mån/);
    const len = s.match(/Rabatten gäller i (\d+) månader/);
    const binding = s.match(/(\d+) mån bindningstid/);
    if (!now || (was && !len) || (!binding && !/Ingen bindningstid/.test(s)) || seen.has(title[1])) return [];
    seen.add(title[1]);
    const gb = title[1].match(/^(\d+) GB/);
    return [plan({
      externalId: title[1].toLowerCase().replace(/[^a-z0-9åäö+]+/g, "-"), provider: "Telia", name: title[1],
      dataGb: gb ? Number(gb[1]) : null, feeOre: ore((was ?? now)[1]),
      campaignFeeOre: was ? ore(now[1]) : null, campaignMonths: was ? Number(len![1]) : null,
      bindingMonths: binding ? Number(binding[1]) : 0,
      terms: "Priset gäller när du beställer på telia.se.", url,
    })];
  });
}

const result = (offers: FoundOffer[]): SourceResult => ({ offers, cashback: [], notes: [] });
const ACCESS = "Öppen prissida. robots.txt tillåter läsning. Läses högst en gång per dygn.";

export const hallon: OfferSource = {
  id: "hallon", name: "Hallon", homepage: "https://www.hallon.se/mobilabonnemang", access: ACCESS, checkedAt: "2026-12-30",
  fetch: async () => result(parseHallon(await get("https://www.hallon.se/mobilabonnemang"))),
};
export const comviq: OfferSource = {
  id: "comviq", name: "Comviq", homepage: "https://www.comviq.se/mobilabonnemang", access: ACCESS, checkedAt: "2026-12-30",
  async fetch({ today }) {
    const urls = ["https://www.comviq.se/mobilabonnemang", "https://www.comviq.se/mobilabonnemang/utan-bindning"];
    const lists = await Promise.all(urls.map(async (u) => parseTele2Family(await get(u), "Comviq", u, today)));
    return result(lists.flat());
  },
};
export const tele2: OfferSource = {
  id: "tele2", name: "Tele2", homepage: "https://www.tele2.se/mobilabonnemang", access: ACCESS, checkedAt: "2026-12-30",
  async fetch({ today }) {
    const u = "https://www.tele2.se/mobilabonnemang";
    return result(parseTele2Family(await get(u), "Tele2", u, today));
  },
};
export const telia: OfferSource = {
  id: "telia", name: "Telia", homepage: "https://www.telia.se/mobilabonnemang", access: ACCESS, checkedAt: "2026-12-30",
  fetch: async () => result(parseTelia(await get("https://www.telia.se/mobilabonnemang"))),
};
