import { describe, expect, it } from "vitest";
import { optimize } from "@/engine/engine";
import type { EngineInput, Plan } from "@/engine/types";
import { campaign, cashback, elOffer, elSlot, input, mobileSlot, offer } from "./helpers";

const only = (p: Plan) => p.slots[0];
/** Varje krona: raderna ska summera till exakt nettovärde i alla tre utfall. */
function expectTraceable(p: Plan) {
  for (const s of p.slots)
    for (const k of ["low", "likely", "high"] as const) {
      expect(s.lines.reduce((a, l) => a + l[k], 0)).toBe(s.net[k]);
      for (const l of s.lines) expect(l.source.text).not.toBe("");
    }
}

describe("gör ingenting", () => {
  it("vinner när alla erbjudanden är dyrare", () => {
    const p = optimize(input({ offers: [offer("Dyr", { phases: [{ months: null, feeOre: 40000 }] })] }));
    expect(only(p).steps).toEqual([]);
    expect(p.net).toEqual({ low: 0, likely: 0, high: 0 });
    expect(only(p).explanation).toMatch(/Inget byte lönar sig/);
  });
  it("vinner när ingenting går att välja", () => {
    expect(only(optimize(input())).steps).toEqual([]);
  });
  it("vinner när tiden kostar mer än vinsten", () => {
    const o = [offer("A", { phases: [{ months: null, feeOre: 29000 }] })]; // vinst 230 kr
    expect(only(optimize(input({ offers: o }))).steps).toHaveLength(1);
    expect(only(optimize(input({ offers: o, hourlyRateOre: 50000 }))).steps).toHaveLength(0);
  });
});

describe("uträkning", () => {
  it("räknar ut ett enkelt byte för hand", () => {
    const p = optimize(input({ offers: [offer("A")] }));
    expect(p.net.likely).toBe(23 * 10000); // byte efter 1 månad, 100 kr billigare i 23 månader
    expectTraceable(p);
  });
  it("räknar med ordinarie pris efter kampanjen", () => {
    // 1 kr i 3 mån, sedan 400 kr. Dyrare totalt än att stanna på 300 kr.
    const trap = campaign("Lockpris", 3, 100, 40000, { bindingMonths: 24, exitFee: null });
    expect(only(optimize(input({ offers: [trap] }))).steps).toEqual([]);
  });
  it("räknar med prishöjning i dagens avtal", () => {
    const slot = mobileSlot({ phases: [{ months: 2, feeOre: 20000 }, { months: null, feeOre: 40000 }] });
    const p = optimize(input({ slots: [slot], offers: [offer("A", { phases: [{ months: null, feeOre: 25000 }] })] }));
    expect(only(p).steps[0].startMonth).toBe(2);
    expect(p.net.likely).toBe(22 * 15000);
    expectTraceable(p);
  });
  it("räknar elens påslag, avgift och spotpris och räknar av gemensam spot", () => {
    const p = optimize(input({ slots: [elSlot()], offers: [elOffer("Billig", 0, 5000)] }));
    // 23 mån × (69 kr + 400 kWh × 10 öre) = 23 × 109 kr
    expect(p.net.likely).toBe(23 * 10900);
    expect(p.net.low).toBe(p.net.likely); // spotpriset påverkar båda lika
    expectTraceable(p);
  });
  it("visar osäkerhet när fast och rörligt pris jämförs", () => {
    const fast = elOffer("Fast", 0, 0, { phases: [{ months: 12, feeOre: 0, energy: { type: "fixed", price: 70000 } }], bindingMonths: 12 });
    const p = optimize(input({ slots: [elSlot()], offers: [fast] }));
    expect(p.net.low).toBeLessThan(p.net.likely);
    expect(p.net.likely).toBeLessThan(p.net.high);
    expect(only(p).lines.some((l) => l.source.kind === "antagande")).toBe(true); // efter fastpriset
    expectTraceable(p);
  });
  it("räknar in kortbonus på båda sidor", () => {
    const p = optimize(input({ offers: [offer("A")], cardBonus: { mobil: { name: "Kort", bp: 100 } } }));
    expect(p.net.likely).toBe(23 * 10000 - 23 * 100);
    expectTraceable(p);
  });
  it("räknar in välkomstbonus och startavgift", () => {
    const p = optimize(input({ offers: [offer("A", { welcomeBonusOre: 30000, startFeeOre: 10000 })] }));
    expect(p.net.likely).toBe(230000 + 20000);
    expectTraceable(p);
  });
});

describe("regler för erbjudanden", () => {
  it("använder aldrig ett utgånget erbjudande", () => {
    const p = optimize(input({ offers: [offer("A", { validUntil: "2027-01-09" })] }));
    expect(only(p).steps).toEqual([]);
    expect(only(p).excluded).toContainEqual({ reason: "Erbjudandet har gått ut", count: 1 });
  });
  it("använder ett erbjudande som gäller till och med i dag", () => {
    expect(only(optimize(input({ offers: [offer("A", { validUntil: "2027-01-10" })] }))).steps).toHaveLength(1);
  });
  it("väntar inte in ett erbjudande som hinner gå ut", () => {
    const slot = mobileSlot({ bindingMonthsLeft: 6 });
    const p = optimize(input({ slots: [slot], offers: [offer("A", { validUntil: "2027-02-01" })] }));
    expect(only(p).steps).toEqual([]);
  });
  it("ger inte återkommande kund nykundskampanj, men karenstiden kan löpa ut", () => {
    const o = campaign("K", 12, 5000, 50000, { quarantineMonths: 6 });
    const recent = optimize(input({ offers: [o], history: [{ provider: "K", endedAt: "2026-12-20" }] }));
    expect(only(recent).steps).toEqual([]);
    const old = optimize(input({ offers: [o], history: [{ provider: "K", endedAt: "2026-01-01" }] }));
    expect(only(old).steps[0].variant).toBe("kampanj");
  });
  it("tolkar okänd karenstid försiktigt", () => {
    const o = campaign("K", 12, 5000, 50000);
    expect(only(optimize(input({ offers: [o], history: [{ provider: "K", endedAt: "2015-01-01" }] }))).steps).toEqual([]);
  });
  it("ger inte dagens kund nykundskampanj", () => {
    const o = campaign("Gammal", 12, 5000, 50000);
    expect(only(optimize(input({ offers: [o] }))).steps).toEqual([]);
  });
  it("respekterar kvarvarande bindningstid", () => {
    const p = optimize(input({ slots: [mobileSlot({ bindingMonthsLeft: 5 })], offers: [offer("A", { validUntil: null })] }));
    expect(only(p).steps[0].startMonth).toBe(5);
    expect(only(p).steps[0].preliminary).toBe(true);
    expect(p.net.likely).toBe(19 * 10000);
  });
  it("betalar brytavgift bara när det lönar sig", () => {
    const run = (ore: number) => optimize(input({
      slots: [mobileSlot({ bindingMonthsLeft: 6, exitFee: { type: "fixed", ore } })], offers: [offer("A")] }));
    expect(only(run(20000)).steps[0].startMonth).toBe(1); // 200 kr < 5 × 100 kr
    expectTraceable(run(20000));
    expect(only(run(60000)).steps[0].startMonth).toBe(6);
  });
  it("respekterar uppsägningstid", () => {
    const p = optimize(input({ slots: [mobileSlot({ noticeDays: 90 })], offers: [offer("A")] }));
    expect(only(p).steps[0].startMonth).toBe(3);
  });
  it("väljer bort för lite surf och för lång bindning", () => {
    const p = optimize(input({ maxBindingMonths: 0, offers: [offer("Liten", { dataGb: 5 }), offer("Bunden", { bindingMonths: 24 })] }));
    expect(only(p).steps).toEqual([]);
    expect(only(p).excluded.map((e) => e.reason).sort()).toEqual(["För lite surf", "Längre bindningstid än du valt"]);
  });
});

describe("cashback", () => {
  it("väger med sannolikhet och räknar noll när den nekas", () => {
    const p = optimize(input({ offers: [offer("A", { cashback: [cashback("S", 20000)] })] }));
    expect(p.net).toEqual({ low: 230000, likely: 246000, high: 250000 });
    expectTraceable(p);
  });
  it("tar högst en källa om villkoren inte tillåter fler", () => {
    const two = [cashback("S1", 20000), cashback("S2", 30000)];
    expect(only(optimize(input({ offers: [offer("A", { cashback: two })] }))).steps[0].cashback.map((c) => c.site)).toEqual(["S2"]);
    const stack = two.map((c) => ({ ...c, stackable: true }));
    expect(only(optimize(input({ offers: [offer("A", { cashback: stack })] }))).steps[0].cashback).toHaveLength(2);
  });
  it("väntar med nästa byte tills cashbacken på dagens avtal är säkrad", () => {
    const run = (ore: number) => optimize(input({ slots: [mobileSlot({ pending: { ore, months: 4 } })], offers: [offer("A")] }));
    expect(only(run(80000)).steps[0].startMonth).toBe(4); // 800 kr är mer än tre månader à 100 kr
    expect(only(run(20000)).steps[0].startMonth).toBe(1);
    expectTraceable(run(20000));
  });
  it("räknar inte hem cashback mot slutet av planen", () => {
    // Bytet blir möjligt två månader före slutet. Cashbacken kräver tre.
    const p = optimize(input({
      slots: [mobileSlot({ bindingMonthsLeft: 22 })],
      offers: [offer("A", { phases: [{ months: null, feeOre: 30000 }], cashback: [cashback("S", 30000, { minActiveMonths: 3 })] })],
    }));
    expect(only(p).steps).toEqual([]);
  });
  it("räknar inte cashback som inte får kombineras med kampanjen", () => {
    const o = campaign("A", 6, 1000, 20000, { cashback: [cashback("S", 20000, { excludesCampaign: true })] });
    expect(only(optimize(input({ offers: [o] }))).steps[0].cashback).toEqual([]);
  });
  it("kräver att avtalet behålls tillräckligt länge", () => {
    const o = campaign("A", 2, 1000, 90000, { cashback: [cashback("S", 20000, { minActiveMonths: 4 })] });
    const p = optimize(input({ offers: [o, offer("B", { phases: [{ months: null, feeOre: 25000 }] })] }));
    const [first, second] = only(p).steps;
    expect(first.provider).toBe("A");
    expect(second.startMonth - first.startMonth).toBe(2); // 160 kr väntat är inte värt två månader à 900 kr
    expect(first.cashback).toEqual([]);
  });
  it("ger bara cashback en gång per medlem när två nummer byter", () => {
    const o = offer("A", { cashback: [cashback("S", 20000, { oncePerMember: true })] });
    const p = optimize(input({ slots: [mobileSlot(), { ...mobileSlot(), id: "m2" }], offers: [o] }));
    expect(p.slots.flatMap((s) => s.steps.flatMap((x) => x.cashback))).toHaveLength(1);
    expect(p.net.likely).toBe(2 * 230000 + 16000);
    expectTraceable(p);
  });
});

describe("sekvens av byten", () => {
  const hop = [campaign("A", 4, 1000, 40000), offer("B", { phases: [{ months: null, feeOre: 15000 }] })];
  it("byter vidare när kampanjen tar slut", () => {
    const p = optimize(input({ offers: hop }));
    expect(only(p).steps.map((s) => [s.provider, s.startMonth])).toEqual([["A", 1], ["B", 5]]);
    expect(p.net.likely).toBe(4 * 29000 + 19 * 15000);
    expect(only(p).steps[1].preliminary).toBe(true);
    expectTraceable(p);
  });
  it("antar inte framtida kampanjer om man inte valt det, och lågt utfall litar aldrig på dem", () => {
    const offers = [campaign("A", 6, 1000, 40000), campaign("B", 6, 1000, 32000)];
    const strict = optimize(input({ offers }));
    expect(only(strict).steps.slice(1).every((s) => s.variant !== "antagen kampanj")).toBe(true);
    const bold = optimize(input({ offers, campaignsRecur: true }));
    expect(only(bold).steps.some((s) => s.variant === "antagen kampanj")).toBe(true);
    expect(bold.net.likely).toBeGreaterThan(strict.net.likely);
    expect(bold.net.low).toBeLessThan(bold.net.likely);
    expectTraceable(bold);
  });
});

describe("mot uttömmande sökning", () => {
  /** Enkel oberoende uträkning: prova alla månader och alla följder av högst tre byten. */
  function brute(i: EngineInput): number {
    const H = i.horizonMonths;
    const keep = 30000 * H;
    let best = 0;
    const fee = (o: EngineInput["offers"][number], n: number, ordinary: boolean) => {
      const ph = ordinary ? o.phases.filter((p) => !p.campaign) : o.phases;
      let left = n, cost = 0;
      for (const p of ph) { const k = p.months === null ? left : Math.min(left, p.months); cost += k * p.feeOre; left -= k; }
      return cost;
    };
    const go = (used: string[], start: number, cost: number) => {
      for (const o of i.offers) {
        const last = used[used.length - 1];
        if (o.id === last) continue;
        const ordinary = start > 2 || used.includes(o.id);
        if (keep - cost - fee(o, H - start, ordinary) - 10_000 * (used.length + 1) > best)
          best = keep - cost - fee(o, H - start, ordinary) - 10_000 * (used.length + 1);
        if (used.length < 2)
          for (let e = start + Math.max(1, o.bindingMonths); e < H; e++) go([...used, o.id], e, cost + fee(o, e - start, ordinary));
      }
    };
    for (let s = 1; s < H; s++) go([], s, 30000 * s);
    return best;
  }
  it("hittar samma bästa värde i 80 slumpade fall", { timeout: 20_000 }, () => {
    let seed = 7;
    const rnd = (n: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
    // En kampanj är aldrig dyrare än det ordinarie priset.
    const ordinaryAbove = (k: number, low: number, o: object) =>
      campaign("O" + k, 2 + rnd(6), low, low + 1000 * rnd(25), o);
    for (let n = 0; n < 80; n++) {
      const offers = Array.from({ length: 4 }, (_, k) =>
        ordinaryAbove(k, 1000 * rnd(20), { bindingMonths: [0, 0, 3, 6][rnd(4)] }));
      const i = input({ horizonMonths: 12, offers });
      const p = optimize(i);
      const steps = only(p).steps.length;
      expect(p.net.likely - 10_000 * steps, "fall " + n).toBeGreaterThanOrEqual(brute(i));
      expectTraceable(p);
    }
  });
});

describe("tre hushåll med samma marknad", () => {
  const offers = [
    campaign("Kampanjbolaget", 4, 900, 32000, { cashback: [cashback("S", 22500, { minActiveMonths: 4 })] }),
    offer("Stabila", { phases: [{ months: null, feeOre: 21000 }] }),
    offer("Billigast", { phases: [{ months: null, feeOre: 20500 }], startFeeOre: 5000 }),
    elOffer("Elbillig", 3900, 11500),
    elOffer("Fastel", 0, 0, { phases: [{ months: 12, feeOre: 3900, energy: { type: "fixed", price: 82000 } }], bindingMonths: 12 }),
  ];
  const run = (mode: EngineInput["mode"], minGainOre = 50000) => optimize(input({ mode, minGainOre, offers, slots: [elSlot(), mobileSlot()] }));
  const count = (p: Plan) => p.slots.reduce((a, s) => a + s.steps.length, 0);
  it("ger olika och rimliga planer", () => {
    const [maxa, lagom, trygg] = [run("MAXA"), run("LAGOM"), run("TRYGG")];
    [maxa, lagom, trygg].forEach(expectTraceable);
    expect(count(maxa)).toBeGreaterThan(count(lagom));
    expect(count(lagom)).toBeGreaterThan(count(trygg));
    expect(maxa.net.likely).toBeGreaterThanOrEqual(lagom.net.likely);
    expect(lagom.net.likely).toBeGreaterThanOrEqual(trygg.net.likely);
    expect(trygg.net.low).toBeGreaterThanOrEqual(0);
  });
  it("är deterministisk", () => {
    expect(run("MAXA")).toEqual(run("MAXA"));
  });
  it("Lagom håller minsta vinst per byte", () => {
    const p = optimize(input({ mode: "LAGOM", minGainOre: 250000, offers: [offer("A")] })); // vinst 2 300 kr
    expect(only(p).steps).toEqual([]);
    expect(only(p).explanation).toMatch(/under gränsen/);
  });
});
