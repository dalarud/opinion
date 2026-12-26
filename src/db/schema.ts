import { boolean, date, foreignKey, integer, pgEnum, pgTable, primaryKey, text, timestamp, unique, uuid, check } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const valEnum = pgEnum("val", ["1", "X", "2"]);
export const villEnum = pgEnum("vill", ["ja", "nej", "vet_inte"]);
export const kupongstatus = pgEnum("kupongstatus", ["utkast", "publicerad"]);
export const amne = pgEnum("amne", ["El", "Politik", "Säkerhet", "Plånboken", "Väder", "Kultur"]);

export const loftesstatus = pgEnum("loftesstatus", ["vantar", "infriat", "delvis", "inte_infriat", "gar_inte_att_avgora"]);

export const sida = pgEnum("sida", ["regering", "opposition"]);

const tid = (namn: string) => timestamp(namn, { withTimezone: true });

export const kuponger = pgTable("kuponger", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  ar: integer().notNull(),
  vecka: integer().notNull(),
  status: kupongstatus().notNull().default("utkast"),
  oppnar: tid("oppnar").notNull(),
  laser: tid("laser").notNull(),
  klar: tid("klar").notNull(),
  /** Svaren (och ev. facit) är påhittade och ska märkas i gränssnittet. */
  testdata: boolean().notNull().default(false),
}, (t) => [unique().on(t.ar, t.vecka)]);

/** Fråga och facitregel låses av en trigger när kupongen är publicerad. */
export const fragor = pgTable("fragor", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  kupongId: integer("kupong_id").notNull().references(() => kuponger.id),
  nummer: integer().notNull(),
  slug: text().notNull().unique(),
  fraga: text().notNull(),
  forklaring: text(),
  amne: amne().notNull(),
  facitregel: text().notNull(),
  kalla: text().notNull(),
  kallaUrl: text("kalla_url"),
  avgors: tid("avgors").notNull(),
  villFraga: text("vill_fraga"),
  /** Vilket tror-svar som betyder att det man vill ska hända blir av. */
  villBlirAv: valEnum("vill_blir_av"),
  /** Vem frågan handlar om. Används bara i redaktionens balansvy. */
  parti: text(),
  sida: sida(),
}, (t) => [
  unique().on(t.kupongId, t.nummer),
  check("vill_hel", sql`(${t.villFraga} is null) = (${t.villBlirAv} is null)`),
]);

export const svarsval = pgTable("svarsval", {
  fragaId: integer("fraga_id").notNull().references(() => fragor.id),
  val: valEnum().notNull(),
  text: text().notNull(),
}, (t) => [primaryKey({ columns: [t.fragaId, t.val] })]);

/** Bara ett slumpat id. Inget namn, ingen e-post, ingen tidpunkt. */
export const deltagare = pgTable("deltagare", {
  id: uuid().primaryKey(),
  testdata: boolean().notNull().default(false),
});

/** Att någon har lämnat in. Med avsikt utan tidpunkt. */
export const inlamningar = pgTable("inlamningar", {
  deltagareId: uuid("deltagare_id").notNull().references(() => deltagare.id, { onDelete: "cascade" }),
  kupongId: integer("kupong_id").notNull().references(() => kuponger.id),
}, (t) => [primaryKey({ columns: [t.deltagareId, t.kupongId] })]);

export const trorSvar = pgTable("tror_svar", {
  deltagareId: uuid("deltagare_id").notNull().references(() => deltagare.id, { onDelete: "cascade" }),
  fragaId: integer("fraga_id").notNull(),
  val: valEnum().notNull(),
}, (t) => [
  primaryKey({ columns: [t.deltagareId, t.fragaId] }),
  foreignKey({ columns: [t.fragaId, t.val], foreignColumns: [svarsval.fragaId, svarsval.val] }),
]);

/** Bara summor. Får aldrig få en kolumn som pekar på en deltagare eller en tidpunkt. */
export const villRaknare = pgTable("vill_raknare", {
  fragaId: integer("fraga_id").notNull(),
  vill: villEnum().notNull(),
  tror: valEnum().notNull(),
  antal: integer().notNull().default(0),
}, (t) => [
  primaryKey({ columns: [t.fragaId, t.vill, t.tror] }),
  foreignKey({ columns: [t.fragaId, t.tror], foreignColumns: [svarsval.fragaId, svarsval.val] }),
]);

export const facit = pgTable("facit", {
  fragaId: integer("fraga_id").primaryKey().references(() => fragor.id),
  struken: boolean().notNull().default(false),
  ratt: valEnum(),
  vadHande: text("vad_hande"),
  kallaUrl: text("kalla_url"),
}, (t) => [
  foreignKey({ columns: [t.fragaId, t.ratt], foreignColumns: [svarsval.fragaId, svarsval.val] }),
  check("struken_eller_ratt", sql`${t.struken} = (${t.ratt} is null)`),
]);

/** Daterade uppföljningar på frågesidan, "Senare". */
export const uppfoljningar = pgTable("uppfoljningar", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  fragaId: integer("fraga_id").notNull().references(() => fragor.id),
  datum: date().notNull(),
  text: text().notNull(),
  kallaUrl: text("kalla_url"),
});

/** Citat, datum, källa, kriterium och senaste datum låses av en trigger vid publicering. */
export const loften = pgTable("loften", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  slug: text().notNull().unique(),
  publicering: kupongstatus().notNull().default("utkast"),
  person: text().notNull(),
  roll: text().notNull(),
  parti: text(),
  sida: sida(),
  amne: amne().notNull(),
  /** Ordagrant citat, eller redaktionens referat om arCitat är falskt. */
  lofte: text().notNull(),
  arCitat: boolean("ar_citat").notNull(),
  datum: date().notNull(),
  kalla: text().notNull(),
  kallaUrl: text("kalla_url"),
  kriterium: text().notNull(),
  senast: date().notNull(),
  status: loftesstatus().notNull().default("vantar"),
  avgjort: date(),
  motivering: text(),
  avgjortKallaUrl: text("avgjort_kalla_url"),
  /** Den omnämndas eget svar, publiceras vid posten. */
  svar: text(),
  fragaId: integer("fraga_id").references(() => fragor.id),
  /** Dagen löftet publicerades här. */
  publicerad: date(),
  /** Visas bara på utkast. */
  anteckning: text(),
  testdata: boolean().notNull().default(false),
}, (t) => [
  check("avgjort_har_datum", sql`(${t.status} = 'vantar') = (${t.avgjort} is null)`),
  check("avgjort_har_motivering", sql`${t.status} = 'vantar' or ${t.motivering} is not null`),
]);

/** Ändrat facit syns öppet med datum och skäl. */
export const rattelser = pgTable("rattelser", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  fragaId: integer("fraga_id").references(() => fragor.id),
  lofteId: integer("lofte_id").references(() => loften.id),
  datum: date().notNull(),
  text: text().notNull(),
}, (t) => [check("rattelse_hor_till_en", sql`(${t.fragaId} is null) <> (${t.lofteId} is null)`)]);

/** Vad redaktionen har gjort. Går bara att lägga till i. Aldrig något om deltagare. */
export const redaktionslogg = pgTable("redaktionslogg", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  tid: tid("tid").notNull(),
  handelse: text().notNull(),
  galler: text().notNull(),
});
