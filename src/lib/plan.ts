import { createHash } from "node:crypto";
import type { Card, CashbackClaim, CashbackOffer, Contract, Household, Offer as DbOffer, ProviderHistory, SpotMonth } from "@prisma/client";
import { addDays, daysBetween, monthsUntil } from "@/engine/dates";
import { optimize } from "@/engine/engine";
import type { Cashback, EngineInput, ExitFee, Holding, Mode, Offer, Phase, Plan, Slot, SpotScenario } from "@/engine/types";
import { db, strings } from "./db";
import { isoDate, isoOrNull, oreKwh, today as now } from "./format";
import { providerKey } from "./provider";

/** Uppgifter äldre än så används inte i planen. */
export const MAX_AGE_DAYS = 30;
/** Så stor andel cashback antas godkännas innan du har egna utfall. */
const PRIOR = { ok: 8, total: 10 };
/** Månadens andel av årsförbrukningen. Antagande, används om huset värms med el. */
const HEATED = [15, 13, 12, 9, 6, 4, 3, 4, 5, 8, 10, 11];

export type HouseholdData = Household & {
  contracts: Contract[]; history: ProviderHistory[]; cards: Card[]; claims: CashbackClaim[];
};
export type Market = { offers: DbOffer[]; cashback: CashbackOffer[]; spot: SpotMonth[] };

const exitFee = (type: string | null, ore: number | null): ExitFee | null =>
  type === "remaining" ? { type: "remaining" } : type === "fixed" && ore !== null ? { type: "fixed", ore } : null;

export function holdingOf(c: Contract, today: string): Holding {
  const until = (d: Date | null) => (d ? monthsUntil(today, isoDate(d)) : 0);
  const campaignEnd = c.campaignFeeOre !== null || c.campaignMilli !== null ? until(c.campaignUntil) : 0;
  const newFee = c.newFeeOre !== null && c.newFeeFrom ? until(c.newFeeFrom) : null;
  const fixed = c.category === "el" && c.energyType === "fixed";
  const fixedEnd = fixed ? until(c.fixedUntil ?? c.bindingUntil) : null;
  const cuts = [...new Set([campaignEnd, newFee ?? 0, fixedEnd ?? 0])].filter((m) => m > 0).sort((a, b) => a - b);
  const phases: Phase[] = [];
  let at = 0;
  for (const cut of [...cuts, null]) {
    // Efter ett fast pris är villkoren okända. Då tar motorns antagande vid.
    if (fixedEnd !== null && at >= fixedEnd) break;
    const inCampaign = at < campaignEnd;
    const fee = newFee !== null && at >= newFee ? c.newFeeOre! : c.feeOre;
    const energy = inCampaign && c.campaignMilli !== null ? c.campaignMilli : c.energyMilli ?? 0;
    phases.push({
      months: cut === null ? null : cut - at,
      feeOre: inCampaign && c.campaignFeeOre !== null ? c.campaignFeeOre : fee,
      ...(c.category === "el" ? { energy: fixed ? { type: "fixed" as const, price: energy } : { type: "spot" as const, markup: energy } } : {}),
      ...(inCampaign ? { campaign: true } : {}),
    });
    at = cut ?? at;
  }
  return {
    id: c.id, provider: c.provider, name: c.name || c.provider, phases,
    bindingMonthsLeft: until(c.bindingUntil), noticeDays: c.noticeDays, exitFee: exitFee(c.exitFeeType, c.exitFeeOre),
    source: { kind: c.sourceUrl ? "erbjudande" : "uppgift", text: c.sourceText, url: c.sourceUrl ?? undefined, date: isoDate(c.updatedAt) },
  };
}

/** Det senaste avtalet för varje behov. Beställda men inte startade avtal räknas som ditt avtal. */
export function currentContracts(contracts: Contract[], today: string): Contract[] {
  const bySlot = new Map<string, Contract>();
  for (const c of contracts) {
    if (c.endDate && isoDate(c.endDate) <= today) continue;
    const old = bySlot.get(c.slot);
    if (!old || (c.startDate && (!old.startDate || c.startDate > old.startDate))) bySlot.set(c.slot, c);
  }
  return [...bySlot.values()].sort((a, b) => a.category.localeCompare(b.category) || a.label.localeCompare(b.label));
}

export function approvalRate(claims: CashbackClaim[]): { permille: number; own: number } {
  const done = claims.filter((c) => ["GODKAND", "UTBETALD", "UTEBLIVEN"].includes(c.status));
  const ok = done.filter((c) => c.status !== "UTEBLIVEN").length;
  return { permille: Math.round((1000 * (ok + PRIOR.ok)) / (done.length + PRIOR.total)), own: done.length };
}

export function spotScenarios(spot: SpotMonth[], zone: string): { months: SpotScenario[]; from: string; to: string; fetched: string } | null {
  const rows = spot.filter((s) => s.zone === zone).sort((a, b) => a.month.localeCompare(b.month));
  const months: SpotScenario[] = [];
  for (let m = 1; m <= 12; m++) {
    const prices = rows.filter((r) => Number(r.month.slice(5)) === m).map((r) => r.avgMilli * 1.25);
    if (!prices.length) return null;
    months.push({
      low: Math.round(Math.min(...prices)), mid: Math.round(prices.reduce((a, b) => a + b, 0) / prices.length), high: Math.round(Math.max(...prices)),
    });
  }
  const fetched = rows.reduce((a, r) => (r.fetchedAt > a ? r.fetchedAt : a), rows[0].fetchedAt);
  return { months, from: rows[0].month, to: rows[rows.length - 1].month, fetched: isoDate(fetched) };
}

export function kwhByMonth(annual: number, electricHeating: boolean): number[] {
  return Array.from({ length: 12 }, (_, i) => (electricHeating ? (annual * HEATED[i]) / 100 : annual / 12));
}

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

export type Built = { input: EngineInput; missing: string[]; stale: number };

export function buildInput(h: HouseholdData, market: Market, today: string): Built {
  const missing: string[] = [];
  const contracts = currentContracts(h.contracts, today);
  const fresh = market.offers.filter((o) => o.active && daysBetween(isoDate(o.fetchedAt), today) <= MAX_AGE_DAYS);
  const stale = market.offers.filter((o) => o.active).length - fresh.length;

  // Samma bolag kan stavas olika. Ge alla samma namn så att nykundskrav fungerar.
  const names = new Map<string, string>();
  for (const o of fresh) if (!names.has(providerKey(o.provider))) names.set(providerKey(o.provider), o.provider);
  const canon = (n: string) => names.get(providerKey(n)) ?? n;

  const spot = spotScenarios(market.spot, h.zone);
  if (!spot && contracts.some((c) => c.category === "el")) missing.push("Spotpriserna för ditt elområde är inte hämtade än.");
  const { permille, own } = approvalRate(h.claims);
  const odds = own ? `. Chansen bygger på dina ${own} avslutade ärenden och ett försiktigt utgångsläge` : ". Chansen är ett antagande tills du har egna utfall";

  const cashbackFor = (o: DbOffer): Cashback[] =>
    market.cashback
      .filter((c) => c.active && c.category === o.category && strings(h.cashbackSites).includes(c.site) &&
        providerKey(c.provider) === providerKey(o.provider) && daysBetween(isoDate(c.fetchedAt), today) <= MAX_AGE_DAYS)
      .map((c) => ({
        id: c.id, site: c.site, amountOre: c.amountOre, permille, newCustomersOnly: c.newCustomersOnly, stackable: c.stackable,
        oncePerMember: c.oncePerMember, excludesCampaign: c.excludesCampaign,
        // Försiktigt: behåll avtalet minst tre månader och tills cashbacken brukar vara godkänd.
        minActiveMonths: Math.max(3, c.minActiveMonths, Math.ceil((c.approvalDays ?? 90) / 30)),
        source: { kind: "erbjudande" as const, text: `${c.site}: ${c.provider}${odds}`, url: c.url, date: isoDate(c.fetchedAt) },
      }));

  const offers: Offer[] = fresh
    .filter((o) => (!strings(o.zones).length || strings(o.zones).includes(h.zone)) && !(h.avoidComplaints && o.complaints))
    .map((o) => {
      const energy = (milli: number | null) =>
        o.category !== "el" ? {} : { energy: o.energyType === "fixed" ? { type: "fixed" as const, price: milli ?? 0 } : { type: "spot" as const, markup: milli ?? 0 } };
      const phases: Phase[] = [];
      if (o.campaignMonths) phases.push({ months: o.campaignMonths, feeOre: o.campaignFeeOre ?? o.feeOre, ...energy(o.campaignMilli ?? o.energyMilli), campaign: true });
      phases.push({ months: o.energyType === "fixed" ? o.bindingMonths : null, feeOre: o.feeOre, ...energy(o.energyMilli) });
      return {
        id: o.id, category: o.category as "el" | "mobil", provider: canon(o.provider), name: o.name, phases,
        bindingMonths: o.bindingMonths, noticeDays: o.noticeDays, newCustomersOnly: o.newCustomersOnly, quarantineMonths: o.quarantineMonths,
        validFrom: isoOrNull(o.validFrom), validUntil: isoOrNull(o.validUntil), campaignUntil: isoOrNull(o.campaignUntil),
        startFeeOre: o.startFeeOre, exitFee: exitFee(o.exitFeeType, o.exitFeeOre), welcomeBonusOre: o.welcomeBonusOre, welcomeMinMonths: o.welcomeMinMonths,
        cashback: cashbackFor(o), dataGb: o.dataGb,
        source: { kind: "erbjudande" as const, text: `${o.provider}: ${o.name}`, url: o.url, date: isoDate(o.fetchedAt) },
      };
    });

  const open = fresh.filter((o) => o.category === "el" && o.energyType === "spot" && o.bindingMonths === 0);
  const afterFixed = open.length
    ? { feeOre: median(open.map((o) => o.feeOre)), markup: median(open.map((o) => o.energyMilli ?? 0)) }
    : { feeOre: 0, markup: 0 };

  const allowed = [h.allowSpot && ("spot" as const), h.allowFixed && ("fixed" as const)].filter((x): x is "spot" | "fixed" => !!x);
  const unknown = contracts.filter((c) => c.category === "el" && c.energyMilli === null);
  for (const c of unknown) missing.push(`Fyll i ${c.energyType === "fixed" ? "elpriset" : "påslaget"} för ${c.provider} under Avtal. Det står på fakturan.`);
  const pending = (c: Contract) => {
    const open = h.claims.filter((x) => x.contractId === c.id && x.keepUntil && isoDate(x.keepUntil) > today && ["FORVANTAD", "REGISTRERAD"].includes(x.status));
    if (!open.length) return {};
    return { pending: {
      ore: open.reduce((a, x) => a + Math.round((x.amountOre * permille) / 1000), 0),
      months: Math.max(...open.map((x) => monthsUntil(today, isoDate(x.keepUntil!)))),
    } };
  };
  const slots: Slot[] = contracts
    .filter((c) => !c.locked)
    .filter((c) => c.category !== "el" || (spot && !unknown.includes(c)))
    .map((c) => ({
      id: c.slot, label: c.label, category: c.category as "el" | "mobil", current: { ...holdingOf(c, today), ...pending(c), provider: canon(c.provider) },
      minDataGb: c.dataGb, needsUnlimited: c.category === "mobil" && c.dataGb === null, allowedEnergy: allowed,
    }));
  if (!contracts.length) missing.push("Inga avtal är inlagda.");
  for (const cat of ["el", "mobil"] as const)
    if (contracts.some((c) => c.category === cat && !c.locked) && !offers.some((o) => o.category === cat)) missing.push(`Det finns inga aktuella priser för ${cat} än.`);

  const card = (on: (c: Card) => boolean) => {
    const best = h.cards.filter(on).sort((a, b) => b.bonusBp - a.bonusBp)[0];
    return best ? { name: best.name, bp: best.bonusBp } : undefined;
  };
  const ended = h.contracts.filter((c) => c.endDate).map((c) => ({ provider: canon(c.provider), endedAt: isoDate(c.endDate!) }));

  return {
    missing, stale,
    input: {
      today, horizonMonths: h.horizonMonths, mode: h.mode as Mode, minGainOre: h.minGainOre, hourlyRateOre: h.hourlyRateOre,
      minutesPerSwitch: h.minutesPerSwitch, maxBindingMonths: h.maxBindingMonths, campaignsRecur: h.campaignsRecur, slots, offers,
      history: [...h.history.map((x) => ({ provider: canon(x.provider), endedAt: isoDate(x.endedAt) })), ...ended],
      cardBonus: { el: card((c) => c.onEl), mobil: card((c) => c.onMobil) },
      kwhByMonth: kwhByMonth(h.annualKwh, h.electricHeating),
      spotByMonth: spot?.months ?? Array(12).fill({ low: 0, mid: 0, high: 0 }),
      spotSource: {
        kind: "spotpris", url: "https://www.elprisetjustnu.se/elpris-api", date: spot?.fetched,
        text: spot ? `Månadssnitt i ${h.zone} ${spot.from} till ${spot.to}, inkl. moms. Lågt och högt är lägsta och högsta året` : "Saknas",
      },
      afterFixed: {
        ...afterFixed,
        source: { kind: "antagande", text: `När ett fast pris löper ut räknar vi med ett vanligt rörligt avtal: ${oreKwh(afterFixed.markup)} i påslag (mitten av ${open.length} avtal)` },
      },
    },
  };
}

export async function loadHousehold(): Promise<HouseholdData | null> {
  return db.household.findFirst({ include: { contracts: true, history: true, cards: true, claims: true } });
}

export async function loadMarket(zone: string): Promise<Market> {
  const [offers, cashback, spot] = await Promise.all([
    db.offer.findMany({ where: { active: true }, orderBy: { id: "asc" } }),
    db.cashbackOffer.findMany({ where: { active: true }, orderBy: { id: "asc" } }),
    db.spotMonth.findMany({ where: { zone }, orderBy: { month: "desc" }, take: 24 }),
  ]);
  return { offers, cashback, spot };
}

export type PlanResult = { household: HouseholdData; market: Market; built: Built; plan: Plan };

export async function computePlan(): Promise<PlanResult | null> {
  const household = await loadHousehold();
  if (!household) return null;
  const market = await loadMarket(household.zone);
  const built = buildInput(household, market, now());
  return { household, market, built, plan: cachedPlan(built.input) };
}

let last: { key: string; plan: Plan } | null = null;
/** Samma underlag ger alltid samma plan, så senaste svaret kan återanvändas. */
function cachedPlan(input: EngineInput): Plan {
  const key = createHash("sha256").update(JSON.stringify(input)).digest("hex");
  if (last?.key !== key) last = { key, plan: optimize(input) };
  return last.plan;
}

export const claimDeadline = (c: Pick<CashbackClaim, "orderedAt" | "claimDays">) =>
  c.claimDays ? addDays(isoDate(c.orderedAt), c.claimDays - 1) : null;
