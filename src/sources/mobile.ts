import { get, getJson, text } from "./http";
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

type TelenorItem = { linkUrl?: string; subscriptionProductOffering?: { id: string; name: string; pricing: { price: number; bindingDiscount?: number; bindingDiscountMonths?: number; bindingMonths?: number; cancellationPeriod?: number } } };
export function parseTelenor(json: { items?: TelenorItem[] }): FoundOffer[] {
  return (json.items ?? []).flatMap(({ subscriptionProductOffering: o, linkUrl }) => {
    if (!o?.pricing?.price) return [];
    const size = o.name.replace(/^Mobilabonnemang\s+/, "");
    const gb = size.match(/^(\d+) GB$/);
    if (!gb && !/^Obegränsat/.test(size)) return [];
    const { price, bindingDiscount = 0, bindingDiscountMonths = 0, bindingMonths = 0, cancellationPeriod = 1 } = o.pricing;
    const discount = bindingDiscount < 0 && bindingDiscountMonths > 0;
    return [plan({
      externalId: size.toLowerCase().replace(/\s+/g, "-"), provider: "Telenor", name: size, dataGb: gb ? Number(gb[1]) : null, feeOre: price * 100,
      campaignFeeOre: discount ? (price + bindingDiscount) * 100 : null, campaignMonths: discount ? bindingDiscountMonths : null,
      bindingMonths, noticeDays: cancellationPeriod * 30, terms: discount ? "Rabatten gäller om du binder dig." : "",
      url: new URL(linkUrl ?? "/handla/mobilabonnemang/", "https://www.telenor.se").href,
    })];
  });
}

type FelloGroup = { products?: { surfVolume: string; regularPrice: string; discountPrice?: string | null; description?: string }[]; discounts?: { type: string; periodInMonths: number }[] | { type: string; periodInMonths: number } };
export function parseFello(json: { subscriptions?: { mobileVoice?: { standard?: FelloGroup } } }, page: string, today: string): FoundOffer[] {
  const g = json.subscriptions?.mobileVoice?.standard;
  const months = [g?.discounts ?? []].flat().find((d) => d.periodInMonths > 0)?.periodInMonths ?? null;
  const until = untilDate(text(page).replace(/Gäller bara till/gi, "gäller t.o.m."), today);
  return (g?.products ?? []).flatMap((p) => {
    const gb = p.surfVolume.match(/^(\d+) GB$/);
    const price = Number(p.regularPrice), now = Number(p.discountPrice);
    const discount = !!p.discountPrice && now < price;
    // Rabatt utan angiven längd, eller bindningstid vi inte känner till, går inte att räkna på.
    if (!gb || !(price > 0) || (discount && !months) || !/Ingen bindningstid/i.test(p.description ?? "")) return [];
    return [plan({
      externalId: `${gb[1]}gb`, provider: "Fello", name: `${gb[1]} GB`, dataGb: Number(gb[1]), feeOre: price * 100,
      campaignFeeOre: discount ? now * 100 : null, campaignMonths: discount ? months : null, campaignUntil: discount ? until : null,
      terms: "Gäller vid nybeställning, inte när du byter abonnemang inom Fello.", url: "https://www.fello.se/mobilabonnemang/",
    })];
  });
}

type ChiliPackage = { packageNo: string; packageName: string; priceIncVat: number; discountAmountIncVat: number; discountMonth: number; prepaidMonth: number };
export function parseChili(list: ChiliPackage[]): FoundOffer[] {
  return list.flatMap((p) => {
    const speed = p.packageName.match(/^(\d+) Mbit\/s$/);
    // Under 10 Mbit/s är för långsamt för att jämföras med vanlig obegränsad surf. Årsköp och tv-paket hoppas över.
    if (p.prepaidMonth || !(speed ? Number(speed[1]) >= 10 : p.packageName === "Full Fart")) return [];
    const discount = p.discountAmountIncVat < 0 && p.discountMonth > 0;
    return [plan({
      externalId: p.packageNo, provider: "Chilimobil", name: `Fri surf, ${speed ? `upp till ${speed[1]} Mbit/s` : "full fart"}`, feeOre: Math.round(p.priceIncVat * 100),
      campaignFeeOre: discount ? Math.round((p.priceIncVat + p.discountAmountIncVat) * 100) : null, campaignMonths: discount ? p.discountMonth : null,
      terms: speed ? `Farten är högst ${speed[1]} Mbit/s.` : "", url: "https://chilimobil.se/",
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
export const telenor: OfferSource = {
  id: "telenor", name: "Telenor", homepage: "https://www.telenor.se/handla/mobilabonnemang/", access: ACCESS, checkedAt: "2026-12-30",
  async fetch() {
    const page = await get("https://www.telenor.se/handla/mobilabonnemang/");
    const grid = page.match(/"productGridContentEntryId":"(\w+)"/)?.[1] ?? "4p0qk6VnArmCi6tB50mTCz";
    return result(parseTelenor(await getJson(`https://www.telenor.se/api/online-sales/product-grid/get-product-grid?productGridContentEntryId=${grid}`)));
  },
};
export const fello: OfferSource = {
  id: "fello", name: "Fello", homepage: "https://www.fello.se/mobilabonnemang/", access: ACCESS, checkedAt: "2026-12-30",
  async fetch({ today }) {
    const [json, page] = await Promise.all([getJson<Parameters<typeof parseFello>[0]>("https://api.fello.se/fello-product-service/v5/products"), get("https://www.fello.se/")]);
    return result(parseFello(json, page, today));
  },
};
export const chilimobil: OfferSource = {
  id: "chilimobil", name: "Chilimobil", homepage: "https://chilimobil.se/", access: ACCESS, checkedAt: "2026-12-30",
  fetch: async () => result(parseChili(JSON.parse(await get("https://chilimobil.se/fetch-nya.php", { action: "getPackages", customerType: "10", subscriptionTypeID: "20", distributorId: "2" })))),
};
