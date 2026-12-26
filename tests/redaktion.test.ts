import { beforeAll, describe, expect, it } from "vitest";
import { asc, eq } from "drizzle-orm";
import { oppnaLokal, type Db } from "@/db/lokal";
import { laggInExempeldata } from "@/db/exempeldata";
import * as s from "@/db/schema";
import { hamtaFraga } from "@/lib/arkiv";
import { giltigSession, rattLosenord, skapaSession } from "@/lib/inloggning";
import { synligaKuponger } from "@/lib/kupong";
import { hamtaLoften } from "@/lib/loften";
import {
  avgorLofte, hamtaLogg, hamtaRedaktionskupong, publiceraKupong, publiceraLofte, raknaBalans, sattFacit, skapaKupong,
  slugga, sparaFraga, sparaLofte, taBortKupong, taBortLofte, type Fragedata, type Loftesdata,
} from "@/lib/redaktion";
import { finnsVecka } from "@/lib/tid";

const NU = new Date("2027-01-10T20:30:00+01:00");
const TIS = new Date("2027-01-19T10:00:00+01:00"); // tisdag vecka 3
let db: Db;
const fraga = (n: number): Fragedata => ({
  fraga: `Händer sak ${n}?`, forklaring: null, amne: "Politik", val: { "1": "Ja", "2": "Nej" }, facitregel: "Regel", kalla: "Källa", kallaUrl: null,
  avgors: "2027-01-22", villFraga: null, villBlirAv: null, parti: null, sida: null,
});
const lofte: Loftesdata = {
  person: "Testa Testsson", roll: "råd", parti: null, sida: null, amne: "Politik", lofte: "Det blir klart.", arCitat: true, datum: "2027-01-05",
  kalla: "Källa", kallaUrl: "https://example.com", kriterium: "Klart.", senast: "2027-02-01", fragaId: null, anteckning: null,
};

beforeAll(async () => { db = await oppnaLokal(); await laggInExempeldata(db); });

describe("kuponger i redaktionen", () => {
  it("går att skapa, fylla i och publicera, och öppnar själv på torsdagen", async () => {
    const id = await skapaKupong(db, 2027, 3, NU);
    await expect(skapaKupong(db, 2027, 3, NU)).rejects.toThrow("redan");
    await expect(skapaKupong(db, 2027, 1, NU)).rejects.toThrow("börjat");
    await expect(publiceraKupong(db, id, NU)).rejects.toThrow("Rad 1 saknar fråga, svar 1 och 2, facitregel, källa");
    const k = (await hamtaRedaktionskupong(db, id))!;
    expect(k.rader).toHaveLength(13);
    for (const r of k.rader) await sparaFraga(db, r.id, fraga(r.nummer));
    await sparaFraga(db, k.rader[4]!.id, { ...fraga(5), avgors: "2027-01-26" });
    await expect(publiceraKupong(db, id, NU)).rejects.toThrow("Rad 5 saknar ett datum inom veckan");
    await sparaFraga(db, k.rader[4]!.id, fraga(5));
    await expect(publiceraKupong(db, id, TIS)).rejects.toThrow("låsts");
    await publiceraKupong(db, id, NU);
    expect((await hamtaRedaktionskupong(db, id))!.rader[0]!.slug).toBe("hander-sak-1-2027-v3");
    await expect(sparaFraga(db, k.rader[0]!.id, fraga(1))).rejects.toThrow("låst");
    await expect(taBortKupong(db, id, NU)).rejects.toThrow("publicerad");
    const synlig = async (t: string) => (await synligaKuponger(db, new Date(t), false)).some((x) => x.id === id);
    expect(await synlig("2027-01-14T11:59:59+01:00")).toBe(false);
    expect(await synlig("2027-01-14T12:00:00+01:00")).toBe(true);
  });
  it("vill-fråga kräver vilket svar som betyder att det blir av", async () => {
    const id = await skapaKupong(db, 2027, 4, NU);
    const r = (await hamtaRedaktionskupong(db, id))!.rader[0]!;
    await expect(sparaFraga(db, r.id, { ...fraga(1), villFraga: "Vill du?" })).rejects.toThrow("vill-fråga");
    await expect(sparaFraga(db, r.id, { ...fraga(1), villFraga: "Vill du?", villBlirAv: "X" })).rejects.toThrow("tomt");
    await taBortKupong(db, id, NU);
    expect(await hamtaRedaktionskupong(db, id)).toBeNull();
  });
});

describe("facit", () => {
  const rad = async () => (await db.select().from(s.fragor).where(eq(s.fragor.slug, "hander-sak-1-2027-v3")))[0]!;
  it("går inte att sätta före låsning eller med ett svar som inte finns", async () => {
    const f = await rad();
    const d = { ratt: "1" as const, vadHande: null, kallaUrl: null, skal: null };
    await expect(sattFacit(db, f.id, d, NU)).rejects.toThrow("låsts");
    await expect(sattFacit(db, f.id, { ...d, ratt: "X" }, TIS)).rejects.toThrow("finns inte");
    expect(await sattFacit(db, f.id, d, TIS)).toBe("nytt");
  });
  it("ett ändrat utfall kräver skäl och syns öppet med datum", async () => {
    const f = await rad();
    const d = { ratt: null, vadHande: "Text", kallaUrl: null };
    await expect(sattFacit(db, f.id, { ...d, skal: null }, TIS)).rejects.toThrow("varför");
    expect(await sattFacit(db, f.id, { ...d, skal: "Källan ändrade sig." }, TIS)).toBe("rattat");
    expect((await hamtaFraga(db, f.slug, null, TIS, false))!.rattelser).toEqual([
      { datum: "2027-01-19", text: "Facit ändrades från ”Ja” till ”struken”. Källan ändrade sig." },
    ]);
  });
  it("databasen stoppar tysta ändringar", async () => {
    const f = await rad();
    await expect(db.update(s.facit).set({ struken: false, ratt: "2" }).where(eq(s.facit.fragaId, f.id))).rejects.toThrow();
    await expect(db.delete(s.facit).where(eq(s.facit.fragaId, f.id))).rejects.toThrow();
    await expect(db.delete(s.rattelser)).rejects.toThrow();
    await expect(db.update(s.redaktionslogg).set({ handelse: "x" })).rejects.toThrow();
  });
});

describe("löften i redaktionen", () => {
  it("utkast, publicering, avgörande och rättelse", async () => {
    const id = await sparaLofte(db, null, { ...lofte, kallaUrl: null });
    await expect(publiceraLofte(db, id, NU)).rejects.toThrow("länk till källan");
    await expect(avgorLofte(db, id, { status: "infriat", motivering: "Ja.", avgjortKallaUrl: null, svar: null, skal: null }, NU)).rejects.toThrow("Publicera");
    await sparaLofte(db, id, lofte);
    await publiceraLofte(db, id, NU);
    await expect(sparaLofte(db, id, lofte)).rejects.toThrow("låst");
    await expect(taBortLofte(db, id, NU)).rejects.toThrow();
    const d = { motivering: "Det blev klart.", avgjortKallaUrl: null, svar: "Tack.", skal: null };
    await expect(avgorLofte(db, id, { ...d, status: "infriat", motivering: null }, NU)).rejects.toThrow("motivering");
    await avgorLofte(db, id, { ...d, status: "infriat" }, NU);
    await expect(avgorLofte(db, id, { ...d, status: "delvis" }, NU)).rejects.toThrow("varför");
    await avgorLofte(db, id, { ...d, status: "delvis", skal: "En del saknades." }, NU);
    const l = (await hamtaLoften(db, false)).find((x) => x.id === id)!;
    expect(l).toMatchObject({ status: "delvis", avgjort: "2027-01-10", svar: "Tack." });
    expect(l.rattelser[0]!.text).toContain("från ”Infriat” till ”Delvis”");
  });
  it("allt viktigt hamnar i loggen, inget om deltagare", async () => {
    const logg = (await hamtaLogg(db)).map((r) => r.handelse);
    for (const h of ["Kupong publicerad", "Facit: Ja", "Rättelse: Ja blev struken", "Löfte publicerat", "Rättelse av löfte: Delvis"]) expect(logg).toContain(h);
    const kolumner = Object.keys((await db.select().from(s.redaktionslogg).orderBy(asc(s.redaktionslogg.id)).limit(1))[0]!);
    expect(kolumner.sort()).toEqual(["galler", "handelse", "id", "tid"]);
  });
});

describe("balans, inloggning och småsaker", () => {
  const post = (parti: string | null, sida: "regering" | "opposition" | null, n: number) => Array.from({ length: n }, () => ({ parti, sida }));
  it("varnar vid slagsida men inte för få eller jämna poster", () => {
    expect(raknaBalans(post("M", "regering", 2), []).varningar).toEqual([]);
    expect(raknaBalans([...post("M", "regering", 2), ...post("KD", "regering", 2)], [...post("S", "opposition", 2), ...post("V", "opposition", 2)]).varningar).toEqual([]);
    expect(raknaBalans(post("S", "opposition", 5), post("M", "regering", 1)).varningar).toHaveLength(2);
  });
  it("sessionen går ut, går inte att förfalska och dör när lösenordet byts", () => {
    const losen = "ett-langt-losenord-1";
    const t = 1_800_000_000_000;
    const kaka = skapaSession(losen, t);
    expect(giltigSession(losen, kaka, t + 1000)).toBe(true);
    expect(giltigSession(losen, kaka, t + 13 * 3_600_000)).toBe(false);
    expect(giltigSession("ett-annat-losenord", kaka, t)).toBe(false);
    expect(giltigSession(losen, kaka.replace(/^\d/, "9"), t)).toBe(false);
    expect(giltigSession(losen, undefined, t)).toBe(false);
    expect(rattLosenord(losen, losen)).toBe(true);
    expect(rattLosenord(losen, `${losen}x`)).toBe(false);
  });
  it("vecka 53 finns 2026 men inte 2027, och länknamn blir läsbara", () => {
    expect([finnsVecka(2026, 53), finnsVecka(2027, 53), finnsVecka(2027, 0)]).toEqual([true, false, false]);
    expect(slugga("Åker räntan över 2 %?")).toBe("aker-rantan-over-2");
  });
});
