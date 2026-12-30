import type { Cashback, EngineInput, Holding, Offer, Slot, Source } from "@/engine/types";

/** Påhittade värden som BARA används i tester. De finns inte i appen. */
export const src: Source = { kind: "erbjudande", text: "Testkälla" };
export const TODAY = "2027-01-10";

export const mobileHolding = (o: Partial<Holding> = {}): Holding => ({
  id: "h", provider: "Gammal", name: "Nuvarande", phases: [{ months: null, feeOre: 30000 }],
  bindingMonthsLeft: 0, noticeDays: 30, exitFee: null, source: { kind: "uppgift", text: "Test" }, ...o,
});
export const mobileSlot = (o: Partial<Holding> = {}, s: Partial<Slot> = {}): Slot => ({
  id: "m1", label: "Mobil", category: "mobil", current: mobileHolding(o), minDataGb: 10, ...s,
});
export const offer = (id: string, o: Partial<Offer> = {}): Offer => ({
  id, category: "mobil", provider: id, name: id, phases: [{ months: null, feeOre: 20000 }], bindingMonths: 0,
  noticeDays: 30, newCustomersOnly: false, quarantineMonths: null, startFeeOre: 0, exitFee: null,
  welcomeBonusOre: 0, welcomeMinMonths: 0, cashback: [], dataGb: 20, source: src, ...o,
});
export const campaign = (id: string, months: number, low: number, ordinary: number, o: Partial<Offer> = {}) =>
  offer(id, { phases: [{ months, feeOre: low, campaign: true }, { months: null, feeOre: ordinary }], newCustomersOnly: true, ...o });
export const cashback = (id: string, amountOre: number, o: Partial<Cashback> = {}): Cashback => ({
  id, site: id, amountOre, permille: 800, newCustomersOnly: false, minActiveMonths: 0, stackable: false,
  oncePerMember: false, source: src, ...o,
});
export const input = (o: Partial<EngineInput> = {}): EngineInput => ({
  today: TODAY, horizonMonths: 24, mode: "MAXA", minGainOre: 50000, hourlyRateOre: 0, minutesPerSwitch: 30,
  maxBindingMonths: 24, campaignsRecur: false, slots: [mobileSlot()], offers: [], history: [],
  kwhByMonth: Array(12).fill(400),
  spotByMonth: Array(12).fill({ low: 50000, mid: 80000, high: 120000 }),
  spotSource: { kind: "spotpris", text: "Test" },
  afterFixed: { feeOre: 4900, markup: 10000, source: { kind: "antagande", text: "Test" } },
  ...o,
});
export const elSlot = (o: Partial<Holding> = {}): Slot => ({
  id: "el", label: "El", category: "el",
  current: { id: "e", provider: "Elgammal", name: "Rörligt", phases: [{ months: null, feeOre: 6900, energy: { type: "spot", markup: 15000 } }],
    bindingMonthsLeft: 0, noticeDays: 14, exitFee: null, source: { kind: "uppgift", text: "Test" }, ...o },
});
export const elOffer = (id: string, feeOre: number, markup: number, o: Partial<Offer> = {}): Offer =>
  offer(id, { category: "el", phases: [{ months: null, feeOre, energy: { type: "spot", markup } }], noticeDays: 14, ...o });
