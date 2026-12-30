import type { CashbackClaim, CashbackOffer, Contract, Offer, SpotMonth } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { claimMail } from "@/lib/claim-mail";
import { contractSchema, CSV_COLUMNS, number, offerSchema, offersFromCsv, parseCsv } from "@/lib/input";
import { digest } from "@/lib/notify";
import { approvalRate, buildInput, currentContracts, holdingOf, kwhByMonth, spotScenarios, type HouseholdData } from "@/lib/plan";
import { reminders, toIcs } from "@/lib/reminders";
import { optimize } from "@/engine/engine";

/** Påhittade värden, bara för tester. */
const T = "2027-01-10";
const d = (s: string) => new Date(s + "T00:00:00Z");
const contract = (o: Partial<Contract> = {}): Contract => ({
  id: "c1", householdId: "h", slot: "s1", label: "Min mobil", category: "mobil", provider: "Gammal", name: "", feeOre: 30000, campaignFeeOre: null, campaignUntil: null,
  newFeeOre: null, newFeeFrom: null, energyType: null, energyMilli: null, campaignMilli: null, fixedUntil: null, assigned: false, bindingUntil: null, noticeDays: 30,
  exitFeeType: null, exitFeeOre: null, dataGb: 10, locked: false, note: "", startDate: null, endDate: null, sourceText: "Din uppgift", sourceUrl: null, updatedAt: d(T), createdAt: d(T), ...o,
} as Contract);
const claim = (o: Partial<CashbackClaim> = {}): CashbackClaim => ({
  id: "k1", householdId: "h", contractId: null, site: "Refunder", provider: "Ny", amountOre: 50000, paidOre: null, orderedAt: d("2026-12-20"), orderRef: "", status: "FORVANTAD",
  claimDays: 60, approvalDays: 60, keepUntil: null, claimedAt: null, updatedAt: d("2026-12-20"), createdAt: d("2026-12-20"), ...o,
} as CashbackClaim);
const offer = (o: Partial<Offer> = {}): Offer => ({
  id: "o1", sourceId: "x", category: "mobil", provider: "Ny AB", name: "10 GB", feeOre: 20000, campaignFeeOre: null, campaignMonths: null, energyType: null, energyMilli: null, campaignMilli: null,
  zones: [], bindingMonths: 0, noticeDays: 30, newCustomersOnly: false, quarantineMonths: null, validFrom: null, validUntil: null, campaignUntil: null, startFeeOre: 0, exitFeeType: null, exitFeeOre: null,
  welcomeBonusOre: 0, welcomeMinMonths: 0, dataGb: 10, complaints: false, commission: false, terms: "", url: "https://example.com", fetchedAt: d(T), active: true, ...o,
} as Offer);
const cash = (o: Partial<CashbackOffer> = {}): CashbackOffer => ({
  id: "b1", sourceId: "x", site: "Refunder", provider: "Ny", category: "mobil", amountOre: 50000, newCustomersOnly: false, minActiveMonths: 0, approvalDays: 60, claimDays: 60, stackable: false,
  oncePerMember: false, excludesCampaign: false, terms: "", url: "https://example.com", fetchedAt: d(T), active: true, ...o,
} as CashbackOffer);
const house = (o: Partial<HouseholdData> = {}): HouseholdData => ({
  id: "h", zone: "SE3", annualKwh: 5000, electricHeating: false, mode: "MAXA", minGainOre: 50000, horizonMonths: 24, hourlyRateOre: 0, minutesPerSwitch: 30, maxBindingMonths: 24,
  campaignsRecur: false, avoidComplaints: true, allowSpot: true, allowFixed: true, cashbackSites: ["Refunder"], contracts: [contract()], history: [], cards: [], claims: [], createdAt: d(T), ...o,
} as HouseholdData);

describe("dagens avtal", () => {
  it("delar upp kampanj och prishöjning i perioder", () => {
    const h = holdingOf(contract({ campaignFeeOre: 10000, campaignUntil: d("2027-03-10"), newFeeOre: 35000, newFeeFrom: d("2027-06-10") }), T);
    expect(h.phases.map((p) => [p.months, p.feeOre])).toEqual([[2, 10000], [3, 30000], [null, 35000]]);
  });
  it("lämnar tiden efter ett fast pris öppen", () => {
    const h = holdingOf(contract({ category: "el", energyType: "fixed", energyMilli: 90000, fixedUntil: d("2027-07-10"), bindingUntil: d("2027-07-10") }), T);
    expect(h.phases).toEqual([{ months: 6, feeOre: 30000, energy: { type: "fixed", price: 90000 } }]);
    expect(h.bindingMonthsLeft).toBe(6);
  });
  it("räknar beställt avtal som ditt, inte det avslutade", () => {
    const old = contract({ endDate: d("2027-02-01") });
    const ny = contract({ id: "c2", provider: "Ny", startDate: d("2027-02-01") });
    expect(currentContracts([old, ny], T).map((c) => c.id)).toEqual(["c2"]);
  });
});

describe("underlag till motorn", () => {
  it("sparar uppgiftens källa och datum hela vägen till raderna", () => {
    const b = buildInput(house(), { offers: [offer()], cashback: [cash()], spot: [] }, T);
    const plan = optimize(b.input);
    expect(b.missing).toEqual([]);
    expect(plan.slots[0].steps[0].provider).toBe("Ny AB");
    for (const l of plan.slots[0].lines) expect(l.source.text, l.label).toBeTruthy();
    expect(plan.slots[0].lines.some((l) => l.source.url === "https://example.com" && l.source.date === T)).toBe(true);
  });
  it("använder inte uppgifter äldre än 30 dagar", () => {
    const b = buildInput(house(), { offers: [offer({ fetchedAt: d("2026-12-01") })], cashback: [], spot: [] }, T);
    expect([b.input.offers.length, b.stale]).toEqual([0, 1]);
  });
  it("tar bara cashback från sajter där man är medlem", () => {
    const run = (sites: string[]) => buildInput(house({ cashbackSites: sites }), { offers: [offer()], cashback: [cash()], spot: [] }, T).input.offers[0].cashback;
    expect(run([])).toEqual([]);
    expect(run(["Refunder"])[0]).toMatchObject({ amountOre: 50000, permille: 800, minActiveMonths: 3 });
  });
  it("skyddar väntande cashback på dagens avtal, men inte när den är godkänd", () => {
    const run = (status: string) => buildInput(house({ claims: [claim({ contractId: "c1", keepUntil: d("2027-04-10"), status: status as never })] }), { offers: [], cashback: [], spot: [] }, T).input.slots[0].current.pending;
    expect(run("REGISTRERAD")).toEqual({ ore: 40000, months: 3 });
    expect(run("GODKAND")).toBeUndefined();
  });
  it("jämför inte låsta avtal", () => {
    const b = buildInput(house({ contracts: [contract({ locked: true })] }), { offers: [offer()], cashback: [], spot: [] }, T);
    expect([b.input.slots, b.missing]).toEqual([[], []]);
  });
  it("räknar inte på el när påslaget eller spotpriset är okänt", () => {
    const b = buildInput(house({ contracts: [contract({ category: "el", energyType: "spot" })] }), { offers: [], cashback: [], spot: [] }, T);
    expect(b.input.slots).toEqual([]);
    expect(b.missing.join()).toMatch(/Spotpriser.*påslaget/s);
  });
  it("lägger moms på spotpriset och tar lägsta och högsta året", () => {
    const rows = Array.from({ length: 24 }, (_, i) => ({ zone: "SE3", month: `${2025 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`, avgMilli: i < 12 ? 40000 : 80000, days: 28, fetchedAt: d(T) })) as SpotMonth[];
    expect(spotScenarios(rows, "SE3")!.months[0]).toEqual({ low: 50000, mid: 75000, high: 100000 });
    expect(spotScenarios(rows.slice(0, 11), "SE3")).toBeNull();
  });
  it("fördelar hela årsförbrukningen", () => {
    for (const heat of [true, false]) expect(Math.round(kwhByMonth(12000, heat).reduce((a, b) => a + b, 0))).toBe(12000);
  });
  it("låter egna utfall ändra chansen för cashback", () => {
    expect(approvalRate([]).permille).toBe(800);
    expect(approvalRate([claim({ status: "UTEBLIVEN" })]).permille).toBe(727);
    expect(approvalRate([claim({ status: "UTBETALD" }), claim()])).toEqual({ permille: 818, own: 1 });
  });
});

describe("påminnelser", () => {
  it("varnar i tid för bindning, kampanj och cashback", () => {
    const r = reminders([contract({ bindingUntil: d("2027-06-30"), campaignFeeOre: 100, campaignUntil: d("2027-05-01") })], [claim()], null, T);
    expect(r.map((x) => [x.date, x.key.split("-")[0]])).toEqual([[T, "reg"], ["2027-01-27", "frist"], ["2027-04-01", "kampanj"], ["2027-05-24", "uppsagning"], ["2027-06-30", "bindning"]]);
  });
  it("skriver en giltig kalenderfil med korta rader", () => {
    const ics = toIcs(reminders([contract({ bindingUntil: d("2027-06-30"), label: "Åsas, mobil" })], [], null, T), new Date("2027-01-10T08:00:00Z"));
    for (const l of ics.split("\r\n")) expect(Buffer.byteLength(l)).toBeLessThanOrEqual(75);
    expect(ics).toContain("Åsas\\, mobil");
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
  });
  it("samlar godkänd cashback i en påminnelse", () => {
    const r = reminders([], [claim({ status: "GODKAND" }), claim({ id: "k2", status: "GODKAND", provider: "Annan" })], null, T);
    expect(r).toHaveLength(1);
    expect(r[0].title).toMatch(/1\s000 kr/);
  });
  it("mejlar bara när det finns något att säga", () => {
    expect(digest([], null)).toBeNull();
    expect(digest([], { was: 100000, now: 200000, steps: ["Mobil: byt från A till B."] })).toMatchObject({ subject: expect.stringContaining("2"), text: expect.stringContaining("byt från A till B") });
  });
  it("skriver reklamation med alla uppgifter", () => {
    const m = claimMail(claim({ orderRef: "A-1" }));
    for (const x of ["A-1", "2026-12-20", "500"]) expect(m.body).toContain(x);
    expect(claimMail(claim()).body).toContain("[fyll i ordernummer]");
  });
});

describe("inmatning", () => {
  it("läser svenska tal", () => {
    expect(["1 200", "109,50", "49 kr", ""].map(number)).toEqual([1200, 109.5, 49, null]);
    expect(number("abc")).toBeNaN();
  });
  const mobil = { category: "mobil", provider: "X", feeOre: "299", noticeDays: "30", dataGb: "10" };
  it("stoppar kortnummer och personnummer", () => {
    for (const provider of ["4111 1111 1111 1111", "19800101-1234"]) expect(contractSchema.safeParse({ ...mobil, provider }).success).toBe(false);
  });
  it("kräver det som räkningen behöver", () => {
    expect(contractSchema.safeParse(mobil).data).toMatchObject({ feeOre: 29900, dataGb: 10, label: "Mobil" });
    expect(contractSchema.safeParse({ ...mobil, feeOre: "" }).success).toBe(false);
    expect(contractSchema.safeParse({ ...mobil, campaignFeeOre: "99" }).success).toBe(false);
    expect(contractSchema.safeParse({ ...mobil, feeOre: "-5" }).success).toBe(false);
    expect(offerSchema.safeParse({ category: "el", provider: "X", name: "Y", feeOre: "0", url: "https://x.se" }).success).toBe(false);
    expect(offerSchema.safeParse({ category: "mobil", provider: "X", name: "Y", feeOre: "0", url: "javascript:alert(1)" }).success).toBe(false);
  });
  it("läser CSV med citattecken, BOM och båda skiljetecknen", () => {
    expect(parseCsv('\ufeffa;b\r\n"x;1";"säg ""hej"""\r\n')).toEqual([["a", "b"], ["x;1", 'säg "hej"']]);
    expect(parseCsv("a,b\n1,2")).toEqual([["a", "b"], ["1", "2"]]);
  });
  it("importerar en hel fil eller ingenting", () => {
    const head = Object.keys(CSV_COLUMNS).join(";");
    const row = "el;Bolag;Rörligt;29;0;3;rörligt;7,5;0;0;14;ja;12;;2027-02-01;;;200;3;nej;Villkor;https://example.com";
    const ok = offersFromCsv(`${head}\n${row}`);
    expect(ok.errors).toEqual([]);
    expect(ok.offers[0]).toMatchObject({ energyType: "spot", energyMilli: 7500, campaignFeeOre: 0, campaignMonths: 3, newCustomersOnly: true, quarantineMonths: 12, welcomeBonusOre: 20000 });
    expect(offersFromCsv(`${head}\n${row}\n${row.replace("29", "dyrt")}`).errors[0]).toContain("Rad 3");
    expect(offersFromCsv("konstig\n1").errors[0]).toContain("konstig");
  });
});
