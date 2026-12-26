import { beforeAll, describe, expect, it } from "vitest";
import { asc, eq, sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { oppnaLokal, type Db } from "@/db/lokal";
import { EXEMPELSPELARE, laggInExempeldata } from "@/db/exempeldata";
import * as s from "@/db/schema";
import { lamnaIn, raderaDeltagare, tolkaInlamning, type Inlamning } from "@/lib/inlamning";
import { hamtaArkiv, hamtaFraga } from "@/lib/arkiv";
import { byggKupongvy, synligaKuponger } from "@/lib/kupong";
import { hamtaLoften, personfacit } from "@/lib/loften";

const NU = new Date("2027-01-10T20:30:00+01:00");
let db: Db;
let v1: typeof s.kuponger.$inferSelect;
let v2: typeof s.kuponger.$inferSelect;
let rader: (typeof s.fragor.$inferSelect)[];

const kupong = (vill: Inlamning["vill"] = {}): Inlamning => ({
  kupongId: v2.id, svar: Object.fromEntries(rader.map((r) => [r.id, "1" as const])), vill,
});
const raknare = () => db.select().from(s.villRaknare).orderBy(asc(s.villRaknare.fragaId), asc(s.villRaknare.vill), asc(s.villRaknare.tror));

beforeAll(async () => {
  db = await oppnaLokal();
  await laggInExempeldata(db);
  await laggInExempeldata(db); // andra gången ska inte göra något
  [v2, v1] = (await synligaKuponger(db, NU, true)) as [typeof v2, typeof v1];
  rader = await db.select().from(s.fragor).where(eq(s.fragor.kupongId, v2.id)).orderBy(asc(s.fragor.nummer));
});

describe("inlämning", () => {
  it("sparas en gång, dubbletter stoppas", async () => {
    const id = randomUUID();
    const fore = await raknare();
    expect(await lamnaIn(db, id, kupong({ [rader[0]!.id]: "ja" }), NU, true)).toBe("ok");
    const efter = await raknare();
    expect(efter.reduce((a, r) => a + r.antal, 0) - fore.reduce((a, r) => a + r.antal, 0)).toBe(1);
    expect(await lamnaIn(db, id, kupong({ [rader[0]!.id]: "ja" }), NU, true)).toBe("redan");
    expect(await raknare()).toEqual(efter);
    const svar = await db.select().from(s.trorSvar).where(eq(s.trorSvar.deltagareId, id));
    expect(svar).toHaveLength(13);
  });

  it("samtidiga dubbletter ger bara en inlämning", async () => {
    const id = randomUUID();
    const svar = await Promise.all([1, 2, 3].map(() => lamnaIn(db, id, kupong(), NU, true)));
    expect(svar.sort()).toEqual(["ok", "redan", "redan"]);
  });

  it("stoppas exakt måndag 08.00 och före torsdag 12.00", async () => {
    const vid = (t: string) => lamnaIn(db, randomUUID(), kupong(), new Date(t), true);
    expect(await vid("2027-01-11T07:59:59.999+01:00")).toBe("ok");
    expect(await vid("2027-01-11T08:00:00+01:00")).toBe("stangd");
    expect(await vid("2027-01-07T11:59:59+01:00")).toBe("stangd");
  });

  it("nekar utkast i drift och ogiltiga val", async () => {
    const id = randomUUID();
    const hel = kupong();
    const { [String(rader[0]!.id)]: _bort, ...ofullstandig } = hel.svar;
    void _bort;
    expect(await lamnaIn(db, id, hel, NU, false)).toBe("ogiltig");
    expect(await lamnaIn(db, id, { ...hel, svar: ofullstandig }, NU, true)).toBe("ogiltig");
    expect(await lamnaIn(db, id, { ...hel, svar: { ...hel.svar, [rader[2]!.id]: "X" } }, NU, true)).toBe("ogiltig"); // raden saknar X
    expect(await lamnaIn(db, id, kupong({ [rader[1]!.id]: "ja" }), NU, true)).toBe("ogiltig"); // raden saknar vill-fråga
    expect(await db.select().from(s.deltagare).where(eq(s.deltagare.id, id))).toHaveLength(0);
  });

  it("nekar indata med fel form", () => {
    expect(tolkaInlamning(null)).toBeNull();
    expect(tolkaInlamning({ kupongId: 1, svar: { 1: "3" }, vill: {} })).toBeNull();
    expect(tolkaInlamning({ kupongId: 1, svar: { "1; drop": "1" }, vill: {} })).toBeNull();
    expect(tolkaInlamning({ kupongId: 1, svar: { 1: "1" }, vill: { 1: "kanske" } })).toBeNull();
    expect(tolkaInlamning({ kupongId: 1, svar: { 1: "1" }, vill: { 1: "ja" } })).not.toBeNull();
  });
});

describe("vill-svar går inte att koppla till en deltagare", () => {
  it("ingen tabell har både vill och något som pekar på en person eller tidpunkt", async () => {
    const { rows } = (await db.execute(sql`
      select table_name, column_name, udt_name from information_schema.columns where table_schema = 'public'`)) as unknown as
      { rows: { table_name: string; column_name: string; udt_name: string }[] };
    const medVillsvar = new Set(rows.filter((r) => r.udt_name === "vill").map((r) => r.table_name));
    expect([...medVillsvar]).toEqual(["vill_raknare"]);
    expect(rows.filter((r) => r.table_name === "vill_raknare").map((r) => r.column_name).sort()).toEqual(["antal", "fraga_id", "tror", "vill"]);
    const persontabeller = ["deltagare", "inlamningar", "tror_svar"];
    expect(rows.filter((r) => persontabeller.includes(r.table_name) && /^(timestamp|date|time)/.test(r.udt_name))).toEqual([]);
  });

  it("två deltagare som vill olika lämnar identiska spår utanför räknaren", async () => {
    const spar = async (vill: Inlamning["vill"]) => {
      const id = randomUUID();
      await lamnaIn(db, id, kupong(vill), NU, true);
      return {
        deltagare: (await db.select().from(s.deltagare).where(eq(s.deltagare.id, id))).map((r) => ({ ...r, id: "" })),
        inlamningar: (await db.select().from(s.inlamningar).where(eq(s.inlamningar.deltagareId, id))).map((r) => ({ ...r, deltagareId: "" })),
        svar: (await db.select().from(s.trorSvar).where(eq(s.trorSvar.deltagareId, id))).map((r) => ({ ...r, deltagareId: "" })),
      };
    };
    expect(await spar({ [rader[0]!.id]: "ja" })).toEqual(await spar({ [rader[0]!.id]: "nej" }));
  });

  it("databasens interna transaktionsnummer avslöjar inte vilken räknare som ökade", async () => {
    for (const vill of [{ [rader[0]!.id]: "ja" as const }, {}]) {
      await lamnaIn(db, randomUUID(), kupong(vill), NU, true);
      const { rows } = (await db.execute(sql`
        select distinct r.xmin::text as x from vill_raknare r join fragor f on f.id = r.fraga_id where f.kupong_id = ${v2.id}`)) as unknown as { rows: { x: string }[] };
      expect(rows).toHaveLength(1);
    }
  });
});

describe("kupongvyn", () => {
  it("visar inte folkets svar före inlämning", async () => {
    const vy = await byggKupongvy(db, v2, randomUUID(), NU);
    expect(vy.deltagare).toBeNull();
    expect(Object.values(vy.resultat).every((r) => r.folket === null && r.vill === null && r.facit === null)).toBe(true);
  });
  it("rättar testkupongen med en struken rad", async () => {
    const vy = await byggKupongvy(db, v1, EXEMPELSPELARE, NU);
    expect(vy.poang).toEqual({ ratt: 8, av: 12 });
    expect(vy.folketsPoang).toEqual({ ratt: 7, av: 12 });
    expect(Object.values(vy.resultat).filter((r) => r.modigt)).toHaveLength(1);
  });
  it("radera mig tar bort svar och inlämning", async () => {
    const id = randomUUID();
    await lamnaIn(db, id, kupong(), NU, true);
    await raderaDeltagare(db, id);
    expect(await db.select().from(s.trorSvar).where(eq(s.trorSvar.deltagareId, id))).toHaveLength(0);
    expect(await db.select().from(s.inlamningar).where(eq(s.inlamningar.deltagareId, id))).toHaveLength(0);
  });
});

describe("låst facitregel", () => {
  it("går att ändra i utkast men inte efter publicering", async () => {
    const [last] = await db.select().from(s.fragor).where(eq(s.fragor.kupongId, v1.id)).limit(1);
    await expect(db.update(s.fragor).set({ facitregel: "ny" }).where(eq(s.fragor.id, last!.id))).rejects.toThrow();
    await expect(db.update(s.svarsval).set({ text: "ny" }).where(eq(s.svarsval.fragaId, last!.id))).rejects.toThrow();
    await expect(db.delete(s.svarsval).where(eq(s.svarsval.fragaId, last!.id))).rejects.toThrow();
    await expect(db.update(s.kuponger).set({ status: "utkast" }).where(eq(s.kuponger.id, v1.id))).rejects.toThrow();
    await db.update(s.fragor).set({ facitregel: "justerad" }).where(eq(s.fragor.id, rader[5]!.id));
    const [andrad] = await db.select().from(s.fragor).where(eq(s.fragor.id, rader[5]!.id));
    expect(andrad!.facitregel).toBe("justerad");
  });
  it("en fråga kan inte flyttas in i en publicerad kupong", async () => {
    await expect(db.update(s.fragor).set({ kupongId: v1.id, nummer: 99 }).where(eq(s.fragor.id, rader[5]!.id))).rejects.toThrow();
  });
});

describe("arkiv och frågesidor", () => {
  it("visar avgjorda frågor, går att söka och filtrera", async () => {
    const alla = await hamtaArkiv(db, NU, true, {});
    expect(alla.rader).toHaveLength(13);
    expect(alla.rader.every((r) => r.vecka === 1)).toBe(true);
    expect((await hamtaArkiv(db, NU, true, { sok: "SIMHALL" })).rader).toHaveLength(1);
    expect((await hamtaArkiv(db, NU, true, { sok: "%" })).rader).toHaveLength(0);
    expect((await hamtaArkiv(db, NU, true, { amne: "El" })).rader.every((r) => r.amne === "El")).toBe(true);
    expect((await hamtaArkiv(db, NU, true, { sida: 2 })).rader).toHaveLength(0);
  });
  it("röjer inte folkets svar på en öppen fråga och visar aldrig utkast i drift", async () => {
    const slug = rader[0]!.slug;
    const f = await hamtaFraga(db, slug, null, NU, true);
    expect(f?.res.folket).toBeNull();
    expect(f?.res.vill).toBeNull();
    expect(await hamtaFraga(db, slug, null, NU, false)).toBeNull();
    expect((await hamtaFraga(db, "test-4", null, NU, true))?.senare).toHaveLength(1);
  });
});

describe("löften", () => {
  it("utkast syns bara i testläge", async () => {
    expect((await hamtaLoften(db, true)).some((l) => l.publicering === "utkast")).toBe(true);
    expect((await hamtaLoften(db, false)).some((l) => l.publicering === "utkast")).toBe(false);
  });
  it("andelen kräver fem avgjorda och räknar inte det som inte går att avgöra", async () => {
    expect(personfacit(await hamtaLoften(db, true))).toEqual([
      { person: "Testa Testsson", roll: "kommunalråd i Exempelstad", infriade: 2, delvis: 1, avgjorda: 5 },
    ]);
  });
  it("ordalydelse och kriterium är låsta efter publicering, status går att fylla i", async () => {
    const id = eq(s.loften.slug, "test-lofte-6");
    await expect(db.update(s.loften).set({ kriterium: "Något annat" }).where(id)).rejects.toThrow();
    await expect(db.update(s.loften).set({ publicering: "utkast" }).where(id)).rejects.toThrow();
    await expect(db.delete(s.loften).where(id)).rejects.toThrow();
    await db.update(s.loften).set({ status: "infriat", avgjort: "2027-01-10", motivering: "Klart." }).where(id);
  });
});
