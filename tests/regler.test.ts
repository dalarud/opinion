import { describe, expect, it } from "vitest";
import { folketsVal, modigtRatt, omdome, procent, raknaPoang, type Utfall, type Val, franMonster, tillMonster } from "@/lib/rattning";
import { arOppen, veckospann, veckotider } from "@/lib/tid";
import { villresultat, type Raknare } from "@/lib/vill";

const ratt = (r: Val): Utfall => ({ struken: false, ratt: r });

describe("poäng", () => {
  const svar = new Map<number, Val>([[1, "1"], [2, "X"], [3, "2"]]);
  it("ger en poäng per rätt", () => {
    expect(raknaPoang(svar, new Map([[1, ratt("1")], [2, ratt("X")], [3, ratt("1")]]))).toEqual({ ratt: 2, av: 3 });
  });
  it("räknar bort strukna rader", () => {
    expect(raknaPoang(svar, new Map([[1, ratt("1")], [2, { struken: true }], [3, ratt("1")]]))).toEqual({ ratt: 1, av: 2 });
  });
  it("räknar inte rader som saknar facit", () => {
    expect(raknaPoang(svar, new Map([[1, ratt("1")]]))).toEqual({ ratt: 1, av: 1 });
  });
  it("ger rätt omdöme", () => {
    expect(omdome({ ratt: 4, av: 13 })).toBe("Veckan ville inte som du.");
    expect(omdome({ ratt: 5, av: 13 })).toBe("Godkänt.");
    expect(omdome({ ratt: 10, av: 13 })).toBe("Du har koll.");
    expect(omdome({ ratt: 13, av: 13 })).toBe("Alla rätt. Har du en tidsmaskin?");
  });
});

describe("folket och modigt rätt", () => {
  it("folkets svar är majoritetens, första valet vid lika", () => {
    expect(folketsVal({ "1": 2, X: 5, "2": 3 })).toBe("X");
    expect(folketsVal({ "1": 5, "2": 5 })).toBe("1");
    expect(folketsVal({})).toBeNull();
  });
  it("modigt rätt kräver rätt svar och under 20 %", () => {
    expect(modigtRatt("X", ratt("X"), { "1": 81, X: 19 })).toBe(true);
    expect(modigtRatt("X", ratt("X"), { "1": 80, X: 20 })).toBe(false);
    expect(modigtRatt("X", ratt("1"), { "1": 81, X: 19 })).toBe(false);
    expect(modigtRatt("X", { struken: true }, { "1": 81, X: 19 })).toBe(false);
  });
  it("procenten blir alltid 100", () => {
    expect(procent([1, 1, 1])).toEqual([34, 33, 33]);
    expect(procent([0, 0])).toEqual([0, 0]);
  });
});

describe("veckans tider", () => {
  const iso = (d: Date) => d.toISOString();
  it("vecka 2 2027 i vintertid", () => {
    const t = veckotider(2027, 2);
    expect([t.oppnar, t.laser, t.klar].map(iso)).toEqual(["2027-01-07T11:00:00.000Z", "2027-01-11T07:00:00.000Z", "2027-01-17T19:00:00.000Z"]);
    expect(veckospann(2027, 2)).toBe("11–17 januari");
    expect(veckospann(2026, 53)).toBe("28 december–3 januari");
  });
  it("låser 08.00 svensk tid måndagen efter byte till sommartid", () => {
    const t = veckotider(2027, 13);
    expect(iso(t.oppnar)).toBe("2027-03-25T11:00:00.000Z");
    expect(iso(t.laser)).toBe("2027-03-29T06:00:00.000Z");
    expect(iso(veckotider(2027, 12).klar)).toBe("2027-03-28T18:00:00.000Z");
  });
  it("låser 08.00 svensk tid måndagen efter byte till vintertid", () => {
    expect(iso(veckotider(2027, 44).laser)).toBe("2027-11-01T07:00:00.000Z");
  });
  it("är öppen till sista millisekunden men inte 08.00 prick", () => {
    const t = veckotider(2027, 13);
    expect(arOppen(t, new Date(t.laser.getTime() - 1))).toBe(true);
    expect(arOppen(t, t.laser)).toBe(false);
    expect(arOppen(t, new Date(t.oppnar.getTime() - 1))).toBe(false);
    expect(arOppen(t, t.oppnar)).toBe(true);
  });
});

describe("vill-resultat", () => {
  const r = (ja: number, nej: number): Raknare[] => [
    { vill: "ja", tror: "1", antal: ja }, { vill: "nej", tror: "2", antal: nej },
  ];
  it("döljs helt under 100 svar", () => {
    expect(villresultat(r(50, 49), "1")).toEqual({ visas: false });
    expect(villresultat(r(50, 50), "1")).toMatchObject({ visas: true, antal: 100 });
  });
  it("döljer korstabellen när en grupp är under 30", () => {
    expect(villresultat(r(71, 29), "1")).toMatchObject({ visas: true, onsketankande: null });
    expect(villresultat(r(29, 71), "1")).toMatchObject({ visas: true, onsketankande: null });
    expect(villresultat(r(70, 30), "1")).toMatchObject({ onsketankande: { villJa: 100, ovriga: 0 } });
  });
});

describe("delat mönster", () => {
  const facit = [{ struken: false, ratt: "1" }, { struken: true }, { struken: false, ratt: "2" }] as const;
  it("säger rätt eller fel men aldrig vad man kryssade", () => {
    expect(tillMonster(["1", "X", "1"], [...facit])).toBe("RSO");
    expect(franMonster("RSO", [...facit])).toEqual({ ratt: 1, av: 2 });
  });
  it("tar inte emot mönster som inte hör till kupongen", () => {
    for (const m of ["", "RRO", "RS", "RSOO", "RS1"]) expect(franMonster(m, [...facit])).toBeNull();
  });
});
