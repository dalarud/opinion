import { beforeEach, describe, expect, it, vi } from "vitest";
import { findProvider, parseMail } from "@/import/parse";
import { mailText } from "@/import/read";
import { appsScript, MANIFEST } from "@/import/script";
import { newSession, passwordOk, sessionOk } from "@/lib/auth";
import { COMVIQ, EON, FORTUM, GRID, mail, MOLNDAL, refunder, WATCH } from "../import-samples";

const one = (o: Parameters<typeof mail>[0]) => { const r = parseMail(mail(o), []); expect(r).toHaveLength(1); return r[0]; };

describe("tolkning av avtal", () => {
  it("rörligt elavtal med rabatt på månadsavgiften", () => {
    expect(one({ from: "noreply@signering.example", files: [{ name: "avtal.pdf", text: EON }] })).toMatchObject({
      kind: "avtal", category: "el", provider: "E.ON", feeOre: 6900, campaignFeeOre: 0, campaignMonths: 6, startDate: "2026-11-22", noticeDays: 30, energyMilli: null, notes: ["Påslaget stod inte i avtalet."],
    });
  });
  it("lägger ihop alla påslag och läser rabattens slutdatum", () => {
    expect(one({ text: MOLNDAL })).toMatchObject({ provider: "Mölndal Energi", feeOre: 4900, campaignFeeOre: 0, energyMilli: 16060, campaignMilli: 9810, campaignUntil: "2027-07-01", startDate: "2026-07-01", noticeDays: 30 });
  });
  it("lägger på moms när avtalet visar priser utan", () => {
    expect(one({ text: FORTUM })).toMatchObject({ provider: "Fortum", feeOre: 6900, campaignFeeOre: 0, campaignMonths: 12, energyMilli: 11475, startDate: null });
  });
  it("läser bytesdatum från elnätsbolaget", () => {
    expect(one({ files: [{ name: "x.pdf", text: GRID }] })).toEqual({ kind: "byte", provider: "E.ON", startDate: "2026-11-29" });
  });
  it("låser barnklockor och sparar inte ordernumret i klartext", () => {
    const c = one({ from: "noreply@hallon.se", files: [{ name: "Avtalssammanfattning.pdf", text: WATCH }] });
    expect(c).toMatchObject({ provider: "Hallon", label: "Barnklocka", feeOre: 4900, dataGb: 0.4, locked: true, startDate: "2026-03-01" });
    expect(JSON.stringify(c)).not.toContain("00000000");
  });
  it("räknar inte in avbetalning på telefon", () => {
    const c = one({ from: "noreply@comviq.se", text: COMVIQ });
    expect(c).toMatchObject({ provider: "Comviq", name: "50 GB", feeOre: 29900, campaignFeeOre: 24900, campaignMonths: 24, bindingMonths: 24, dataGb: 50 });
    expect(JSON.stringify(c)).not.toContain("070");
  });
  it("följer cashback från registrerad till godkänd", () => {
    expect(one({ from: "Refunder <support@refunder.se>", subject: "Din cashback har registrerats", text: refunder("E.ON", "500") })).toMatchObject({ kind: "cashback", provider: "E.ON", amountOre: 50000, status: "REGISTRERAD" });
    expect(one({ from: "support@refunder.se", subject: "Din cashback har blivit godkänd", text: refunder("Comviq", "1 384") })).toMatchObject({ amountOre: 138400, status: "GODKAND" });
    expect(one({ from: "support@refunder.se", subject: "Cashbacken har registrerats!", text: "Vi har precis registrerat ditt inrapporterade köp du gjorde hos Mölndal Energi vilket innebär att det har registrerats 400.00 kr i cashback" })).toMatchObject({ provider: "Mölndal Energi", amountOre: 40000 });
    expect(one({ from: "support@refunder.se", subject: "Din cashback har blivit godkänd", text: "| Butik | Datum | Cashback |\n|---|---|---|\n| Skobutiken | 2025-10-06 | 3,48 kr |\n| Fortum | 2025-10-24 | 300 kr |" })).toMatchObject({ provider: "Fortum", amountOre: 30000 });
    expect(parseMail(mail({ from: "support@refunder.se", subject: "Din cashback har registrerats", text: refunder("Skobutiken", "50") }), [])).toEqual([]);
  });
  it("hittar inget i reklam och fakturor", () => {
    for (const text of ["Byt till E.ON! Rörligt pris från 0 kr i månaden.", "Faktura från Hallon. Att betala 80,00 kr, avgift 49 kr/mån", ""])
      expect(parseMail(mail({ from: "info@eon.se", text }), [])).toEqual([]);
  });
  it("känner igen bolag från prisunderlaget", () => {
    expect(findProvider(["Avtal med Exempelkraft AB"], [{ name: "Exempelkraft", category: "el" }])?.name).toBe("Exempelkraft");
    expect(findProvider(["Exempelkraften"], [{ name: "Exempelkraft", category: "el" }])).toBeNull();
  });
  it("gör rader av tabeller i HTML-mejl", () => {
    expect(mailText("<style>x{}</style><table><tr><td>Månadsavgift:</td><td>69&nbsp;kr</td></tr></table>")).toBe("Månadsavgift:\n69 kr");
  });
});

describe("mejlskriptet", () => {
  it("är giltig kod och kan bara läsa post", () => {
    expect(() => new Function(appsScript("https://exempel.se/api/import", "nyckel"))).not.toThrow();
    const scopes = JSON.parse(MANIFEST).oauthScopes.join(" ");
    expect(scopes).toContain("gmail.readonly");
    expect(scopes).not.toMatch(/mail\.google\.com|gmail\.(modify|send|compose)/);
  });
});

describe("inloggning", () => {
  beforeEach(() => { vi.unstubAllEnvs(); vi.stubEnv("APP_PASSWORD", "ett långt lösenord"); });
  it("godkänner rätt lösenord och egen kaka", () => {
    expect([passwordOk("ett långt lösenord"), passwordOk("fel"), passwordOk("")]).toEqual([true, false, false]);
    const { value } = newSession();
    expect(sessionOk(value)).toBe(true);
    expect(sessionOk(value, Date.now() + 61 * 86_400_000)).toBe(false);
    expect(sessionOk(`${Number(value.split(".")[0]) + 1}.${value.split(".")[1]}`)).toBe(false);
    vi.stubEnv("APP_PASSWORD", "nytt");
    expect(sessionOk(value)).toBe(false);
  });
  it("är stängd när lösenord saknas", () => {
    vi.stubEnv("APP_PASSWORD", ""); vi.stubEnv("ALLOW_NO_PASSWORD", "");
    expect([sessionOk("1.x"), sessionOk(undefined), passwordOk("")]).toEqual([false, false, false]);
  });
});
