import { providerKey } from "@/lib/provider";
import { get, pool, text } from "./http";
import type { FoundCashback, OfferSource } from "./types";

const SKIP = /företag|bredband|förläng|förny|familj|\btv\b|med mobil|\+\s*mobil|laddbox|solcell|värmepump/i;

export function parseStore(html: string, provider: string, category: "el" | "mobil", url: string): FoundCashback | null {
  const rows = [...html.matchAll(/<dt>([^<]+)<\/dt>\s*<dd[^>]*>\s*([\d\s\u00a0]+) kr\s*<\/dd>/g)]
    .map((m) => ({ label: m[1].trim(), kr: Number(m[2].replace(/[\s\u00a0]/g, "")) }))
    .filter((r) => r.kr > 0 && !SKIP.test(r.label) && (category === "el" ? /elavtal|avtal/i : /abonnemang/i).test(r.label));
  if (!rows.length) return null;
  const t = text(html);
  const from = t.indexOf("Godkännandetid");
  const section = t.slice(from, t.indexOf("Kampanjer från samma kategori", from));
  const terms = section.slice(section.indexOf("Villkor") + 7).trim();
  const active = terms.match(/(?:aktivt|kvar)[^.]{0,40}?minst (\d+) månad/i);
  const usual = section.match(/inom (\d+) dagar/);
  return {
    externalId: `${providerKey(provider)}-${category}`,
    site: "Refunder", provider, category,
    // Finns flera nivåer räknar vi med den lägsta som kan gälla.
    amountOre: Math.min(...rows.map((r) => r.kr)) * 100,
    newCustomersOnly: true,
    minActiveMonths: active ? Number(active[1]) : 0,
    excludesCampaign: /inte betalas ut om den kombineras med andra rabatter/i.test(terms),
    approvalDays: usual ? Number(usual[1]) : null,
    claimDays: 60,
    terms: terms.slice(0, 1500),
    url,
  };
}

export const refunder: OfferSource = {
  id: "refunder", name: "Refunder", homepage: "https://www.refunder.se/",
  access: "Öppna butikssidor. robots.txt tillåter läsning och villkoren (9 juni 2026) har inget förbud. Oregistrerade köp måste anmälas innan 60 dagar har gått.",
  checkedAt: "2026-12-30",
  async fetch({ providers }) {
    const xml = await get("https://www.refunder.se/sitemap/stores.xml");
    const known = new Map(providers.map((p) => [providerKey(p.name), p]));
    const stores = [...xml.matchAll(/<loc>(https:\/\/www\.refunder\.se\/butiker\/([a-z0-9-]+)-\d+)<\/loc>/g)].flatMap((m) => {
      const p = known.get(providerKey(m[2].replace(/-/g, " ")));
      return p ? [{ url: m[1], p }] : [];
    });
    const found = (await pool(stores, 3, async (s) => {
      const html = await get(s.url).catch(() => null);
      return html && parseStore(html, s.p.name, s.p.category, s.url);
    })).filter((x): x is FoundCashback => !!x);
    // Samma bolag kan ha flera sidor. Behåll den lägsta.
    const unique = new Map<string, FoundCashback>();
    for (const c of found) {
      const old = unique.get(c.externalId);
      if (!old || c.amountOre < old.amountOre) unique.set(c.externalId, c);
    }
    return { offers: [], cashback: [...unique.values()], notes: [`${stores.length} butikssidor lästes.`] };
  },
};
