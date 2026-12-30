import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { allowed, parseRobots } from "@/sources/http";
import { noticeDays, toOffer, type Detail } from "@/sources/elpriskollen";
import { parseChili, parseFello, parseHallon, parseTele2Family, parseTelenor, parseTelia, untilDate } from "@/sources/mobile";
import { parseStore } from "@/sources/refunder";
import { recentMonths } from "@/sources/spot";
import { providerKey } from "@/lib/provider";

/** Utdrag ur källornas riktiga sidor, hämtade 2026-12-30. */
const file = (n: string) => readFileSync(new URL("../fixtures/" + n, import.meta.url), "utf8");
const TODAY = "2026-12-30";

describe("Elpriskollen", () => {
  const detail = (id: number) => JSON.parse(file(`elpriskollen-${id}.json`)) as Detail;
  it("tolkar rörligt pris med nykundsrabatt, inklusive moms", () => {
    const o = toOffer(detail(76722), "SE3", 2000, new Set())!;
    // 470,40 kr/år exkl. moms = 49 kr/mån. Rabatten tar bort avgiften i 6 månader.
    expect(o).toMatchObject({ provider: "Skellefteå Kraft AB", energyType: "spot", feeOre: 4900, campaignFeeOre: 0, campaignMonths: 6, newCustomersOnly: true, bindingMonths: 0 });
    expect(o.energyMilli).toBe(21288); // 17,03 öre × 1,25
    expect(o.campaignMilli).toBe(21288 - 7500);
  });
  it("tolkar fast pris", () => {
    expect(toOffer(detail(73648), "SE3", 2000, new Set([78]))!).toMatchObject({ energyType: "fixed", energyMilli: 130375, feeOre: 2500, bindingMonths: 12, noticeDays: 14, campaignMonths: null, complaints: true });
  });
  it("hoppar över avtal där delarna inte ger totalpriset", () => {
    const d = detail(76722);
    d.JamforKostnader.PaslagRorligt = 5;
    expect(toOffer(d, "SE3", 2000, new Set())).toBeNull();
  });
  it("räknar kalendermånad försiktigt", () => {
    expect([noticeDays(1, "K"), noticeDays(1, "M"), noticeDays(14, "D")]).toEqual([60, 30, 14]);
  });
});

describe("mobil", () => {
  it("Hallon", () => {
    const o = parseHallon(file("hallon.html"));
    expect(o).toHaveLength(5);
    expect(o[0]).toMatchObject({ dataGb: 5, campaignFeeOre: 900, campaignMonths: 4, feeOre: 10900, bindingMonths: 0 });
  });
  it("Comviq, med slutdatum över årsskiftet", () => {
    const o = parseTele2Family(file("comviq.html"), "Comviq", "https://x", TODAY);
    expect(o.map((x) => [x.dataGb, x.campaignFeeOre, x.campaignMonths, x.feeOre])).toEqual([[100, 17900, 6, 35900], [20, 10900, 6, 22900], [5, 5900, 6, 12900]]);
    expect(o[0].campaignUntil).toBe("2027-01-18");
  });
  it("Tele2", () => {
    const o = parseTele2Family(file("tele2.html"), "Tele2", "https://x", TODAY);
    expect(o.map((x) => [x.dataGb, x.feeOre, x.bindingMonths])).toEqual([[15, 32900, 24], [null, 47900, 24], [null, 51900, 24]]);
  });
  it("Telia, utan familje- och ungdomsavtal", () => {
    const o = parseTelia(file("telia.html"));
    expect(o.find((x) => x.name === "10 GB")).toMatchObject({ feeOre: 29900, campaignFeeOre: null, bindingMonths: 0, dataGb: 10 });
    expect(o.find((x) => x.name === "Obegränsad")).toMatchObject({ feeOre: 49900, campaignFeeOre: 44900, campaignMonths: 12, bindingMonths: 24 });
    expect(o.some((x) => /Ungdom|Extra/.test(x.name))).toBe(false);
  });
  it("Telenor", () => {
    const o = parseTelenor(JSON.parse(file("telenor.json")));
    expect(o.find((x) => x.name === "25 GB")).toMatchObject({ feeOre: 39900, campaignFeeOre: 34900, campaignMonths: 24, bindingMonths: 24, dataGb: 25 });
    expect(o.find((x) => x.name === "Obegränsat")).toMatchObject({ feeOre: 49900, dataGb: null });
  });
  it("Fello, med rabattens längd och slutdatum", () => {
    const o = parseFello(JSON.parse(file("fello.json")), "<p>Gäller bara till 3 januari 2027</p>", TODAY);
    expect(o[0]).toMatchObject({ dataGb: 5, feeOre: 12000, campaignFeeOre: 2000, campaignMonths: 4, campaignUntil: "2027-01-03", bindingMonths: 0 });
  });
  it("Chilimobil, utan långsam surf och årsköp", () => {
    const o = parseChili(JSON.parse(file("chilimobil.json")));
    expect(o.map((x) => x.name)).toEqual(["Fri surf, upp till 10 Mbit/s", "Fri surf, upp till 100 Mbit/s", "Fri surf, full fart"]);
    expect(o[0]).toMatchObject({ feeOre: 29900, campaignFeeOre: 19900, campaignMonths: 2, dataGb: null });
  });
  it("hoppar över nya format i prisunderlaget", () => {
    expect([parseTelenor({}), parseFello({}, "", TODAY), parseChili([])]).toEqual([[], [], []]);
  });
  it("ger tom lista när sidan ändrats, aldrig gissade priser", () => {
    for (const html of ["<html></html>", "<p>Nytt utseende 99 kr</p>"]) {
      expect(parseHallon(html)).toEqual([]);
      expect(parseTelia(html)).toEqual([]);
      expect(parseTele2Family(html, "Comviq", "u", TODAY)).toEqual([]);
    }
  });
  it("tolkar slutdatum", () => {
    expect(untilDate("gäller t.o.m. 31 december", "2026-12-30")).toBe("2026-12-31");
    expect(untilDate("ingen uppgift", TODAY)).toBeNull();
  });
});

describe("Refunder", () => {
  it("läser belopp, villkor och krav på tid", () => {
    expect(parseStore(file("refunder-hallon.html"), "Hallon", "mobil", "u")).toMatchObject({ amountOre: 22500, minActiveMonths: 4, approvalDays: 75, claimDays: 60 });
  });
  it("väljer lägsta nivån när flera kan gälla", () => {
    expect(parseStore(file("refunder-eon.html"), "E.ON", "el", "u")!.amountOre).toBe(40000);
    expect(parseStore(file("refunder-comviq.html"), "Comviq", "mobil", "u")!.amountOre).toBe(10000);
  });
});

describe("robots.txt", () => {
  const rules = parseRobots("User-agent: GPTBot\nDisallow: /\n\nUser-agent: *\nDisallow: /kassa/*\nDisallow: *drawer*\nAllow: /\n");
  it("följer reglerna för alla robotar", () => {
    expect(allowed(rules, "/mobilabonnemang")).toBe(true);
    expect(allowed(rules, "/kassa/steg1")).toBe(false);
    expect(allowed(rules, "/x/drawer?y")).toBe(false);
    expect(allowed(parseRobots("User-agent: *\nDisallow: /"), "/a")).toBe(false);
  });
});

it("känner igen leverantörer som stavas olika", () => {
  expect(providerKey("E.ON ")).toBe(providerKey("eon"));
  expect(providerKey("Mölndal Energi AB")).toBe(providerKey("molndal energi"));
  expect(providerKey("Greenely Premium AB")).toBe(providerKey("greenely"));
  expect(providerKey("Motala Energi AB")).not.toBe(providerKey("Mölndal Energi AB"));
});
it("räknar fram hela månader bakåt över årsskifte", () => {
  expect(recentMonths("2027-01-10", 3)).toEqual(["2026-12", "2026-11", "2026-10"]);
});
