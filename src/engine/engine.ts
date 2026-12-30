import { addDays, addMonths } from "./dates";
import type {
  Cashback, EngineInput, Holding, Line, Offer, Outcome, Phase, Plan, Slot, SlotPlan, Source, Step,
} from "./types";

/** Så länge antar vi att ett erbjudande utan slutdatum finns kvar. */
export const OPEN_OFFER_DAYS = 45;
/** Minsta tid från beställning till start. */
export const LEAD_DAYS = 14;
/** Maxa byter bara om bytet ger minst så här mycket (100 kr). */
export const MAXA_MIN_GAIN = 10_000;
const BEAM = 400;
const CANDIDATES = 16;

const SPOT = ["low", "mid", "high"] as const;
type Vec = [number, number, number];
type Case = "low" | "likely" | "high";
type Variant = Step["variant"];
type Contract = { offer: Offer; variant: Variant; eligibleNew: boolean } | { holding: Holding };
type Tenure = { contract: Contract; start: number; skipCashback?: boolean };
type Path = Tenure[];
type Closed = { likely: Vec; low: Vec; high: Vec };
type Label = { path: Path; sum: Closed; score?: number };

const zero = (): Vec => [0, 0, 0];
const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const addClosed = (a: Closed, b: Closed): Closed => ({
  likely: add(a.likely, b.likely), low: add(a.low, b.low), high: add(a.high, b.high),
});
const kr = (ore: number) =>
  (ore / 100).toLocaleString("sv-SE", { maximumFractionDigits: ore % 100 ? 2 : 0 }) + " kr";
const oreKwh = (m: number) => (m / 1000).toLocaleString("sv-SE", { maximumFractionDigits: 1 }) + " öre/kWh";

const isOffer = (c: Contract): c is Extract<Contract, { offer: Offer }> => "offer" in c;
const base = (c: Contract) => (isOffer(c) ? c.offer : c.holding);
const hasCampaign = (o: Offer) => o.phases.some((p) => p.campaign);
const ordinaryPhases = (o: Offer) => {
  const rest = o.phases.filter((p) => !p.campaign);
  return rest.length ? rest : o.phases;
};
const hasFixedEnergy = (o: Offer) => o.phases.some((p) => p.energy?.type === "fixed");

type Segment = { phase: Phase; months: number[]; assumed: boolean };

export function optimize(input: EngineInput): Plan {
  validate(input);
  const perSlot = input.slots.map((slot) => new SlotSolver(input, slot));
  const candidates = perSlot.map((s) => s.solve());

  // Kombinera delplanerna och kontrollera regler som gäller hela hushållet.
  type Combo = { labels: Label[]; score: number };
  let combos: Combo[] = [{ labels: [], score: 0 }];
  candidates.forEach((labels, i) => {
    const next: Combo[] = [];
    for (const combo of combos)
      for (const label of labels) {
        const adjusted = withoutDuplicateCashback(combo.labels, label, perSlot[i]);
        const all = [...combo.labels, adjusted];
        if (breaksYearlyCap(input, all)) continue;
        next.push({ labels: all, score: combo.score + perSlot[i].score(adjusted) });
      }
    combos = next.sort((a, b) => b.score - a.score).slice(0, 300);
  });

  const best = combos[0];
  const slots = best.labels.map((l, i) => perSlot[i].describe(l));
  return {
    today: input.today,
    horizonMonths: input.horizonMonths,
    mode: input.mode,
    slots,
    net: slots.reduce((a, s) => sum(a, s.net), { low: 0, likely: 0, high: 0 }),
  };
}

const sum = (a: Outcome, b: Outcome): Outcome => ({
  low: a.low + b.low, likely: a.likely + b.likely, high: a.high + b.high,
});

function validate(i: EngineInput) {
  if (!Number.isInteger(i.horizonMonths) || i.horizonMonths < 1 || i.horizonMonths > 36)
    throw new Error("Planens längd måste vara 1–36 månader");
  if (i.kwhByMonth.length !== 12 || i.spotByMonth.length !== 12)
    throw new Error("Förbrukning och spotpris måste ha tolv månader");
}

function yearlyCap(input: EngineInput): number {
  return input.mode === "MAXA" ? 6 : input.mode === "LAGOM" ? 2 : 1;
}

function breaksYearlyCap(input: EngineInput, labels: Label[]): boolean {
  const starts = labels.flatMap((l) => l.path.slice(1).map((t) => t.start));
  // Maxa har taket per avtal. Lagom och Trygg har det för hela hushållet.
  if (input.mode === "MAXA") return false;
  return starts.some((s) => starts.filter((x) => x >= s && x < s + 12).length > yearlyCap(input));
}

function cashbackKeys(solver: SlotSolver, label: Label): Set<string> {
  const keys = new Set<string>();
  label.path.forEach((t, i) => {
    for (const c of solver.cashbackFor(t, solver.endOf(label.path, i)))
      if (c.oncePerMember) keys.add(c.site + "|" + base(t.contract).provider);
  });
  return keys;
}

/** Samma köp hos samma sajt ger bara cashback en gång per medlem. */
function withoutDuplicateCashback(done: Label[], label: Label, solver: SlotSolver): Label {
  const used = new Set(done.flatMap((l) => [...cashbackKeys(solver, l)]));
  if (!used.size) return label;
  let changed = false;
  const path = label.path.map((t, i) => {
    const clash = solver
      .cashbackFor(t, solver.endOf(label.path, i))
      .some((c) => c.oncePerMember && used.has(c.site + "|" + base(t.contract).provider));
    if (clash) changed = true;
    return clash ? { ...t, skipCashback: true } : t;
  });
  return changed ? solver.toLabel(path) : label;
}

class SlotSolver {
  private keep: Closed;
  private excluded = new Map<string, number>();
  private fallbackMonthly = 0;
  private startMonth: number;
  /** Sista dag då något erbjudande i underlaget säkert finns kvar. */
  private lastKnownDate: string;

  constructor(private input: EngineInput, private slot: Slot) {
    this.startMonth = Number(input.today.slice(5, 7)) - 1;
    this.lastKnownDate = input.offers.reduce((a, o) => {
      const d = o.campaignUntil ?? o.validUntil ?? a;
      return d > a ? d : a;
    }, addDays(input.today, OPEN_OFFER_DAYS));
    this.keep = this.close({ contract: { holding: slot.current }, start: 0 }, input.horizonMonths);
  }

  // ---------- Sökning ----------

  solve(): Label[] {
    const { input } = this;
    const nothing: Label = this.toLabel([{ contract: { holding: this.slot.current }, start: 0 }]);
    const offers = this.preselect();
    const cap = input.mode === "TRYGG" ? 1 : input.mode === "LAGOM" ? 4 : 8;
    const finished = new Map<string, Label>([[this.key(nothing.path), nothing]]);
    let level: { path: Path; closed: Closed }[] = [
      { path: nothing.path, closed: { likely: zero(), low: zero(), high: zero() } },
    ];

    for (let depth = 0; depth < cap && level.length; depth++) {
      const next: typeof level = [];
      for (const node of level) {
        const held = node.path[node.path.length - 1];
        for (const month of this.leaveMonths(held)) {
          const closed = addClosed(node.closed, this.close(held, month));
          const order = this.orderDate(held, month);
          for (const offer of offers) {
            const contract = this.contractAt(offer, order, node.path);
            if (!contract) continue;
            const path = [...node.path, { contract, start: month }];
            if (this.tooMany(path)) continue;
            next.push({ path, closed });
            const label = this.finish(path, closed);
            finished.set(this.key(path), label);
          }
        }
      }
      level = next
        .map((n) => ({ n, p: this.potential(n.path, n.closed) }))
        .sort((a, b) => b.p - a.p)
        .slice(0, BEAM)
        .map((x) => x.n);
    }

    const ranked = [...finished.values()].sort((a, b) => this.score(b) - this.score(a));
    const top = ranked.slice(0, 60);
    if (!top.includes(nothing)) top.push(nothing);
    this.bestSwitch = ranked
      .filter((l) => l.path.length > 1)
      .sort((a, b) => this.net(b).likely - this.net(a).likely)[0];
    return top;
  }

  private bestSwitch: Label | undefined;

  /** Väljer ut erbjudanden som kan ingå i en bra plan. */
  private preselect(): Offer[] {
    const { input, slot } = this;
    const reject = (reason: string) => {
      this.excluded.set(reason, (this.excluded.get(reason) ?? 0) + 1);
      return false;
    };
    const start: Path = [{ contract: { holding: slot.current }, start: 0 }];
    const suitable = input.offers.filter((o) => {
      if (o.category !== slot.category) return false;
      if (o.validUntil && o.validUntil < input.today) return reject("Erbjudandet har gått ut");
      if (o.bindingMonths > input.maxBindingMonths) return reject("Längre bindningstid än du valt");
      if (slot.category === "mobil") {
        const enough =
          o.dataGb === null || (!slot.needsUnlimited && (o.dataGb ?? 0) >= (slot.minDataGb ?? 0));
        if (!enough) return reject("För lite surf");
      }
      if (slot.category === "el" && slot.allowedEnergy) {
        const type = hasFixedEnergy(o) ? "fixed" : "spot";
        if (!slot.allowedEnergy.includes(type)) return reject("Avtalsform du valt bort");
      }
      if (o.newCustomersOnly && !this.isNewCustomer(o.provider, o.quarantineMonths, input.today, start))
        reject("Kampanj bara för nya kunder");
      return true;
    });

    const H = input.horizonMonths;
    const ordinaryCost = (o: Offer) =>
      hasFixedEnergy(o)
        ? Infinity
        : this.close({ contract: { offer: o, variant: "ordinarie", eligibleNew: false }, start: 0 }, H).likely[1];
    const byOrdinary = [...suitable].sort((a, b) => ordinaryCost(a) - ordinaryCost(b) || cmp(a.id, b.id));
    const cheapest = byOrdinary[0] ? ordinaryCost(byOrdinary[0]) : Infinity;
    this.fallbackMonthly = Math.min(cheapest, this.keep.likely[1]) / H;

    const earliest = this.leaveMonths(start[0])[0];
    if (earliest === undefined) return [];
    const byCampaign = suitable
      .map((o) => {
        const contract = this.contractAt(o, this.orderDate(start[0], earliest), start);
        if (!contract) return { o, p: -Infinity };
        return { o, p: this.potential([...start, { contract, start: earliest }], this.close(start[0], earliest)) };
      })
      .sort((a, b) => b.p - a.p || cmp(a.o.id, b.o.id))
      .map((x) => x.o);
    return [...new Set([...byCampaign.slice(0, CANDIDATES), ...byOrdinary.slice(0, 6)])];
  }

  /** Månader då det är meningsfullt att lämna ett avtal. */
  private leaveMonths(t: Tenure): number[] {
    const key = this.tenureKey(t);
    let hit = this.leaveCache.get(key);
    if (!hit) this.leaveCache.set(key, (hit = this.computeLeaveMonths(t)));
    return hit;
  }
  private leaveCache = new Map<string, number[]>();

  private tenureKey(t: Tenure): string {
    const c = t.contract;
    return (isOffer(c) ? c.offer.id + "|" + c.variant + "|" + c.eligibleNew : "nu") + "|" + t.start + (t.skipCashback ? "|utan" : "");
  }

  private computeLeaveMonths(t: Tenure): number[] {
    const c = t.contract;
    const H = this.input.horizonMonths;
    const notice = Math.ceil(Math.max(base(c).noticeDays, LEAD_DAYS) / 30);
    const binding = isOffer(c) ? c.offer.bindingMonths : c.holding.bindingMonthsLeft;
    const free = t.start + Math.max(binding, notice, 1);
    const months = new Set([free]);
    if (base(c).exitFee && binding > notice) months.add(t.start + notice);
    let at = t.start;
    for (const p of this.phasesOf(c)) {
      if (p.months === null) break;
      at += p.months;
      if (at > free) months.add(at);
    }
    // Så länge kända kampanjer kan beställas kan det löna sig att vänta någon månad.
    for (let m = free + 1; m <= free + 4 && this.orderDate(t, m) <= this.lastKnownDate; m++) months.add(m);
    if (isOffer(c)) {
      const minimums = [c.offer.welcomeMinMonths, ...c.offer.cashback.map((x) => x.minActiveMonths)];
      for (const m of minimums) if (t.start + m > free) months.add(t.start + m);
    } else {
      if (c.holding.pending && c.holding.pending.months > free) months.add(c.holding.pending.months);
      // När karenstiden löper ut kan en gammal kund bli ny kund igen.
      for (const h of this.input.history)
        for (const o of this.input.offers)
          if (o.provider === h.provider && o.quarantineMonths) {
            for (let m = free + 1; m < H; m++)
              if (addMonths(h.endedAt, o.quarantineMonths) <= this.orderDate(t, m)) {
                months.add(m);
                break;
              }
          }
    }
    return [...months].filter((m) => m < H).sort((a, b) => a - b);
  }

  private orderDate(held: Tenure, month: number): string {
    // Hela månader, så att "byt om en månad med en månads uppsägning" betyder beställ i dag.
    const lead = Math.ceil(Math.max(base(held.contract).noticeDays, LEAD_DAYS) / 30);
    return addMonths(this.input.today, Math.max(0, month - lead));
  }

  private isNewCustomer(provider: string, quarantine: number | null, order: string, path: Path): boolean {
    if (base(path[path.length - 1].contract).provider === provider) return false;
    const ended = this.input.history.filter((h) => h.provider === provider).map((h) => h.endedAt);
    path.forEach((t, i) => {
      if (i < path.length - 1 && base(t.contract).provider === provider)
        ended.push(addMonths(this.input.today, path[i + 1].start));
    });
    // Okänd karenstid tolkas försiktigt: tidigare kund räknas inte som ny.
    return ended.every((e) => quarantine !== null && addMonths(e, quarantine) <= order);
  }

  private contractAt(offer: Offer, order: string, path: Path): Contract | null {
    const held = path[path.length - 1];
    if (isOffer(held.contract) && held.contract.offer.id === offer.id) return null;
    const { input } = this;
    if (offer.validFrom && order < offer.validFrom) return null;
    if (offer.validUntil && order > offer.validUntil) return null;

    const isNew = this.isNewCustomer(offer.provider, offer.quarantineMonths, order, path);
    const eligible = isNew || !offer.newCustomersOnly;
    const known =
      order <= (offer.campaignUntil ?? offer.validUntil ?? addDays(input.today, OPEN_OFFER_DAYS));
    if (hasFixedEnergy(offer)) return known && eligible ? { offer, variant: "kampanj", eligibleNew: isNew } : null;
    if (eligible && known)
      return { offer, variant: hasCampaign(offer) ? "kampanj" : "ordinarie", eligibleNew: isNew };
    if (eligible && input.campaignsRecur && (hasCampaign(offer) || offer.cashback.length || offer.welcomeBonusOre))
      return { offer, variant: "antagen kampanj", eligibleNew: isNew };
    // Utan kampanj: ordinarie pris, men bara om avtalet är öppet för alla.
    if (!eligible && !hasCampaign(offer)) return null;
    return { offer, variant: "ordinarie", eligibleNew: false };
  }

  private tooMany(path: Path): boolean {
    const starts = path.slice(1).map((t) => t.start);
    const cap = yearlyCap(this.input);
    return starts.some((s) => starts.filter((x) => x >= s && x < s + 12).length > cap);
  }

  // ---------- Kostnader ----------

  private phasesOf(c: Contract, forCase: Case = "likely"): Phase[] {
    if (!isOffer(c)) return c.holding.phases;
    if (c.variant === "ordinarie" && hasCampaign(c.offer)) return ordinaryPhases(c.offer);
    if (c.variant === "antagen kampanj" && forCase === "low") return ordinaryPhases(c.offer);
    return c.offer.phases;
  }

  private segments(t: Tenure, end: number, forCase: Case): Segment[] {
    const out: Segment[] = [];
    let m = t.start;
    const range = (from: number, to: number) => Array.from({ length: Math.max(0, to - from) }, (_, i) => from + i);
    for (const phase of this.phasesOf(t.contract, forCase)) {
      if (m >= end) break;
      const stop = phase.months === null ? end : Math.min(end, m + phase.months);
      out.push({ phase, months: range(m, stop), assumed: false });
      m = stop;
    }
    if (m < end) {
      const last = out[out.length - 1]?.phase;
      const { afterFixed } = this.input;
      const phase: Phase =
        this.slot.category === "el"
          ? { months: null, feeOre: afterFixed.feeOre, energy: { type: "spot", markup: afterFixed.markup } }
          : { months: null, feeOre: last?.feeOre ?? 0 };
      out.push({ phase, months: range(m, end), assumed: true });
    }
    return out.filter((s) => s.months.length);
  }

  private energyCost(seg: Segment, scenario: 0 | 1 | 2): number {
    const e = seg.phase.energy;
    if (!e) return 0;
    let total = 0;
    for (const m of seg.months) {
      const cal = (this.startMonth + m) % 12;
      const price = e.type === "fixed" ? e.price : this.input.spotByMonth[cal][SPOT[scenario]] + e.markup;
      total += (this.input.kwhByMonth[cal] * price) / 1000;
    }
    return Math.round(total);
  }

  private bonus(cost: number): number {
    const bp = this.input.cardBonus?.[this.slot.category]?.bp ?? 0;
    return Math.round((cost * bp) / 10_000);
  }

  endOf(path: Path, i: number): number {
    return path[i + 1]?.start ?? this.input.horizonMonths;
  }

  cashbackFor(t: Tenure, end: number): Cashback[] {
    const c = t.contract;
    if (!isOffer(c) || t.skipCashback || c.offer.cashback.length === 0) return [];
    if (c.variant === "ordinarie" && !this.cashbackKnown(c.offer, t)) return [];
    // Kravet måste uppfyllas inom planen. Annars skulle bonusen räknas men inte kostnaden.
    const length = end - t.start;
    const ok = c.offer.cashback.filter(
      (x) =>
        length >= x.minActiveMonths &&
        (c.eligibleNew || !x.newCustomersOnly) &&
        !(x.excludesCampaign && c.variant !== "ordinarie" && hasCampaign(c.offer)),
    );
    const value = (x: Cashback) => Math.round((x.amountOre * x.permille) / 1000);
    const single = [...ok].sort((a, b) => value(b) - value(a) || cmp(a.id, b.id)).slice(0, 1);
    const stack = ok.filter((x) => x.stackable);
    const total = (xs: Cashback[]) => xs.reduce((s, x) => s + value(x), 0);
    return total(stack) > total(single) ? stack : single;
  }

  private cashbackKnown(offer: Offer, t: Tenure): boolean {
    return addMonths(this.input.today, t.start) <= addDays(this.input.today, OPEN_OFFER_DAYS + 31);
  }

  private welcome(t: Tenure, end: number): number {
    const c = t.contract;
    if (!isOffer(c) || !c.offer.welcomeBonusOre) return 0;
    if (c.variant === "ordinarie" && !c.eligibleNew) return 0;
    const length = end - t.start;
    return length >= c.offer.welcomeMinMonths ? c.offer.welcomeBonusOre : 0;
  }

  private exitCost(t: Tenure, end: number): number {
    if (end >= this.input.horizonMonths) return 0;
    const c = t.contract;
    const binding = isOffer(c) ? c.offer.bindingMonths : c.holding.bindingMonthsLeft;
    const left = t.start + binding - end;
    const fee = base(c).exitFee;
    if (left <= 0 || !fee) return 0;
    if (fee.type === "fixed") return fee.ore;
    return this.segments({ ...t, start: t.start }, t.start + binding, "likely")
      .flatMap((s) => s.months.filter((m) => m >= end).map(() => s.phase.feeOre))
      .reduce((a, b) => a + b, 0);
  }

  /** Väntande cashback på dagens avtal som riskeras om man lämnar för tidigt. */
  private pendingLoss(t: Tenure, end: number): number {
    const p = isOffer(t.contract) ? undefined : t.contract.holding.pending;
    return p && end < p.months && end < this.input.horizonMonths ? p.ore : 0;
  }

  private timeCost(): number {
    return Math.round((this.input.hourlyRateOre * this.input.minutesPerSwitch) / 60);
  }

  private cache = new Map<string, Closed>();

  /** Kostnad (minus bonusar) för ett avtal från start till end. */
  private close(t: Tenure, end: number): Closed {
    const c = t.contract;
    const key = this.tenureKey(t) + "|" + end;
    const hit = this.cache.get(key);
    if (hit) return hit;
    const run = (k: Case): Vec => {
      const segs = this.segments(t, end, k);
      const vec = [0, 1, 2].map((s) => {
        const cost = segs.reduce(
          (a, g) => a + g.phase.feeOre * g.months.length + this.energyCost(g, s as 0 | 1 | 2), 0);
        return cost - this.bonus(cost);
      }) as Vec;
      let extra = this.exitCost(t, end) + this.pendingLoss(t, end);
      if (isOffer(c)) {
        extra += c.offer.startFeeOre + this.timeCost();
        if (!(k === "low" && c.variant === "antagen kampanj")) extra -= this.welcome(t, end);
        for (const x of this.cashbackFor(t, end)) extra -= cashbackValue(x, k);
      }
      return vec.map((v) => v + extra) as Vec;
    };
    const closed = { likely: run("likely"), low: run("low"), high: run("high") };
    this.cache.set(key, closed);
    return closed;
  }

  private finish(path: Path, closed: Closed): Label {
    return { path, sum: addClosed(closed, this.close(path[path.length - 1], this.input.horizonMonths)) };
  }

  toLabel(path: Path): Label {
    let closed: Closed = { likely: zero(), low: zero(), high: zero() };
    path.forEach((t, i) => {
      if (i < path.length - 1) closed = addClosed(closed, this.close(t, path[i + 1].start));
    });
    return this.finish(path, closed);
  }

  private scenarios(l: Label) {
    const diff = (k: Case) => l.sum[k].map((v, i) => this.keep.likely[i] - v);
    const low = diff("low");
    const high = diff("high");
    return {
      lowAt: low.indexOf(Math.min(...low)) as 0 | 1 | 2,
      highAt: high.indexOf(Math.max(...high)) as 0 | 1 | 2,
      net: { low: Math.min(...low), likely: diff("likely")[1], high: Math.max(...high) },
    };
  }

  net(l: Label): Outcome {
    return this.scenarios(l).net;
  }

  /** Värdet som planer rangordnas efter. Vår ersättning ingår aldrig. */
  score(l: Label): number {
    return (l.score ??= this.computeScore(l));
  }

  private computeScore(l: Label): number {
    const net = this.net(l);
    const { mode, minGainOre } = this.input;
    const hurdle = mode === "MAXA" ? MAXA_MIN_GAIN : Math.max(100, minGainOre);
    return (mode === "TRYGG" ? net.low : net.likely) - hurdle * (l.path.length - 1);
  }

  /** Uppskattar hur bra en påbörjad plan kan bli. Styr bara sökordningen. */
  private potential(path: Path, closed: Closed): number {
    const t = path[path.length - 1];
    const H = this.input.horizonMonths;
    let best = -this.close(t, H).likely[1];
    for (const m of this.leaveMonths(t))
      best = Math.max(best, -this.close(t, m).likely[1] - this.fallbackMonthly * (H - m));
    return best - closed.likely[1];
  }

  private key(path: Path): string {
    return path.map((t) => (isOffer(t.contract) ? t.contract.offer.id : "nu") + "@" + t.start).join(">");
  }

  // ---------- Beskrivning ----------

  describe(l: Label): SlotPlan {
    const { slot, input } = this;
    const { net, lowAt, highAt } = this.scenarios(l);
    const keepTenure: Tenure = { contract: { holding: slot.current }, start: 0 };
    const at = { low: lowAt, likely: 1 as const, high: highAt };
    const lines = l.path.length === 1 ? [] : [
      ...this.costLines(keepTenure, input.horizonMonths, at, 1, "Behålla: "),
      ...l.path.flatMap((t, i) => this.costLines(t, this.endOf(l.path, i), at, -1, i ? "Ny plan: " : "Fram till bytet: ")),
    ];
    const rejected = l.path.length === 1 && this.bestSwitch ? this.bestSwitch : null;
    const steps = l.path.slice(1).map((t, i) => this.step(l.path, i + 1, t));
    return {
      slotId: slot.id,
      label: slot.label,
      category: slot.category,
      steps,
      net,
      keepCost: { low: this.keep.likely[lowAt], likely: this.keep.likely[1], high: this.keep.likely[highAt] },
      lines,
      explanation: this.explain(l, rejected),
      rejected: rejected
        ? { name: base(rejected.path[1].contract).name, provider: base(rejected.path[1].contract).provider, net: this.net(rejected) }
        : null,
      excluded: [...this.excluded].map(([reason, count]) => ({ reason, count })),
    };
  }

  private explain(l: Label, rejected: Label | null): string {
    if (l.path.length > 1) return "Bytet ger mer än att behålla dagens avtal, även när ordinarie pris efter kampanjen räknas in.";
    if (!rejected) return "Inga erbjudanden passar just nu. Behåll avtalet.";
    const n = this.net(rejected);
    if (n.likely <= 0) return "Inget byte lönar sig just nu. Behåll avtalet.";
    if (this.input.mode === "TRYGG" && n.low < this.input.minGainOre)
      return `Bästa bytet ger troligen ${kr(n.likely)}, men vinsten är inte säker. I läget Trygg behåller vi avtalet.`;
    const limit = this.input.mode === "MAXA" ? MAXA_MIN_GAIN : this.input.minGainOre;
    if (n.likely < limit * (rejected.path.length - 1))
      return `Bästa bytet ger troligen ${kr(n.likely)}. Det är under gränsen på ${kr(limit)} per byte.`;
    return "Andra byten i hushållet ger mer. Du har nått högsta antalet byten per år för ditt läge.";
  }

  private costLines(t: Tenure, end: number, at: Record<Case, 0 | 1 | 2>, sign: 1 | -1, prefix: string): Line[] {
    const c = t.contract;
    const own = base(c);
    const lines: Line[] = [];
    const cases: Case[] = ["low", "likely", "high"];
    // Raderna för att behålla dagens avtal använder alltid dagens villkor.
    const segs = Object.fromEntries(cases.map((k) => [k, this.segments(t, end, k)])) as Record<Case, Segment[]>;
    const signed = (n: number) => (n === 0 ? 0 : sign * n);
    const push = (label: string, detail: string, o: Outcome, source: Source) =>
      lines.push({ label: prefix + label, detail, low: signed(o.low), likely: signed(o.likely), high: signed(o.high), source });
    const total: Outcome = { low: 0, likely: 0, high: 0 };

    const emit = (list: Segment[], only: Case[]) => {
      for (const g of list) {
        const n = g.months.length;
        const when = `månad ${g.months[0] + 1}–${g.months[n - 1] + 1}`;
        const source = g.assumed ? (this.slot.category === "el" ? this.input.afterFixed.source : own.source) : own.source;
        const pick = (f: (k: Case) => number): Outcome => {
          const o = { low: 0, likely: 0, high: 0 };
          for (const k of only) o[k] = f(k);
          return o;
        };
        const fee = pick(() => g.phase.feeOre * n);
        if (g.phase.feeOre || !g.phase.energy)
          push(`${own.provider}, ${g.phase.campaign ? "kampanjpris" : "månadsavgift"}`, `${n} mån × ${kr(g.phase.feeOre)} (${when})`, fee, source);
        for (const k of only) total[k] += fee[k];
        const e = g.phase.energy;
        if (e) {
          const cost = pick((k) => this.energyCost(g, at[k]));
          for (const k of only) total[k] += cost[k];
          const kwh = g.months.reduce((a, m) => a + this.input.kwhByMonth[(this.startMonth + m) % 12], 0);
          const amount = kwh.toLocaleString("sv-SE", { maximumFractionDigits: 0 }) + " kWh";
          if (e.type === "fixed") push(`${own.provider}, fast elpris`, `${amount} × ${oreKwh(e.price)} (${when})`, cost, source);
          else {
            const markup = Math.round((kwh * e.markup) / 1000);
            const m = pick(() => markup);
            const spot = { low: cost.low - m.low, likely: cost.likely - m.likely, high: cost.high - m.high };
            push(`${own.provider}, påslag`, `${amount} × ${oreKwh(e.markup)} (${when})`, m, source);
            push(`${own.provider}, spotpris`, `${amount} × spotpris per månad (${when})`, spot, this.input.spotSource);
          }
        }
      }
    };
    if (isOffer(c) && c.variant === "antagen kampanj") {
      emit(segs.likely, ["likely", "high"]);
      emit(segs.low, ["low"]);
    } else emit(segs.likely, cases);

    const card = this.input.cardBonus?.[this.slot.category];
    if (card?.bp)
      push(`Kortbonus, ${card.name}`, `${(card.bp / 100).toLocaleString("sv-SE")} % av kostnaden`,
        { low: -this.bonus(total.low), likely: -this.bonus(total.likely), high: -this.bonus(total.high) },
        { kind: "uppgift", text: "Ditt kort" });

    const same = (n: number): Outcome => ({ low: n, likely: n, high: n });
    const exit = this.exitCost(t, end);
    if (exit) push(`${own.provider}, avgift för att lämna i förtid`, "Bindningstid kvar vid bytet", same(exit), own.source);
    const lost = this.pendingLoss(t, end);
    if (lost) push(`${own.provider}, väntande cashback går förlorad`, "Du lämnar innan den är godkänd", same(lost), own.source);
    if (isOffer(c)) {
      if (c.offer.startFeeOre) push(`${own.provider}, startavgift`, "Engångsavgift", same(c.offer.startFeeOre), own.source);
      const welcome = this.welcome(t, end);
      if (welcome)
        push(`${own.provider}, välkomstbonus`, "Engångsbelopp",
          { low: c.variant === "antagen kampanj" ? 0 : -welcome, likely: -welcome, high: -welcome }, own.source);
      for (const x of this.cashbackFor(t, end))
        push(`Cashback från ${x.site}`, `${kr(x.amountOre)} × ${Math.round(x.permille / 10)} % chans att den godkänns`,
          { low: -cashbackValue(x, "low"), likely: -cashbackValue(x, "likely"), high: -cashbackValue(x, "high") }, x.source);
      const time = this.timeCost();
      if (time)
        push("Din tid", `${this.input.minutesPerSwitch} min × ${kr(this.input.hourlyRateOre)} per timme`, same(time),
          { kind: "uppgift", text: "Ditt timvärde" });
    }
    return lines;
  }

  private step(path: Path, i: number, t: Tenure): Step {
    const c = t.contract as Extract<Contract, { offer: Offer }>;
    const o = c.offer;
    const { today, horizonMonths } = this.input;
    const startDate = addMonths(today, t.start);
    const orderDate = this.orderDate(path[i - 1], t.start);
    const preliminary = c.variant === "antagen kampanj" || orderDate > addDays(today, OPEN_OFFER_DAYS);
    const risks: string[] = [];
    if (c.variant === "antagen kampanj") risks.push("Vi antar att en liknande kampanj finns då. Det är inte säkert.");
    else if (preliminary) risks.push("Priset är dagens. Kontrollera det igen innan du beställer.");
    const ends = c.variant === "kampanj" && o.phases.find((p) => p.campaign);
    if (ends && ends.months) risks.push(`Kampanjen slutar ${addMonths(startDate, ends.months)}. Då gäller ordinarie pris.`);
    if (o.bindingMonths) risks.push(`Bindningstid ${o.bindingMonths} månader. Lämnar du tidigare kan du få betala en avgift.`);
    if (t.start + o.bindingMonths > horizonMonths) risks.push("Bindningstiden är längre än planen. Kostnaden efter planens slut är inte medräknad.");
    if (o.newCustomersOnly && c.variant !== "ordinarie") risks.push("Kampanjen gäller bara nya kunder.");
    if (o.phases.some((p) => p.energy?.type === "spot")) risks.push("Elpriset är rörligt och kan bli högre eller lägre.");
    const cashback = this.cashbackFor(t, this.endOf(path, i)).map((x) => ({
      id: x.id, site: x.site, amountOre: x.amountOre,
      keepUntil: x.minActiveMonths ? addMonths(startDate, x.minActiveMonths) : null,
    }));
    if (cashback.length) risks.push("Cashbacken kan nekas. Lågt utfall räknar med noll.");
    for (const x of cashback) if (x.keepUntil) risks.push(`Behåll avtalet till minst ${x.keepUntil} så att cashbacken hinner godkännas.`);
    return {
      slotId: this.slot.id, offerId: o.id, provider: o.provider, name: o.name,
      fromProvider: base(path[i - 1].contract).provider,
      orderDate, startDate, startMonth: t.start, variant: c.variant, preliminary,
      bindingUntil: o.bindingMonths ? addMonths(startDate, o.bindingMonths) : null,
      cashback,
      risks,
    };
  }
}

function cashbackValue(x: Cashback, k: Case): number {
  if (k === "low") return 0;
  if (k === "high") return x.amountOre;
  return Math.round((x.amountOre * x.permille) / 1000);
}

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
