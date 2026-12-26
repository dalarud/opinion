import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import type { Db } from "./lokal";
import * as s from "./schema";
import { svenskTid, veckotider } from "@/lib/tid";
import type { Val } from "@/lib/rattning";
import type { Vill } from "@/lib/vill";

/** Den påhittade spelare vars kryss visas på testkupongen när man själv inte har spelat. */
export const EXEMPELSPELARE = "00000000-0000-4000-8000-000000000001";

const ANTAL = 200;
type Fordelning = [number, number, number];
type Amne = (typeof s.amne.enumValues)[number];

type Fraga = {
  slug: string;
  fraga: string;
  forklaring?: string;
  amne: Amne;
  /** [1, X, 2]. X är null på rader med två val. */
  val: [string, string | null, string];
  regel: string;
  kalla: string;
  /** Dag i januari 2027. */
  dag: number;
  /** Påhittade svar, med avsikt i jämna tal. Summan är alltid 200. */
  folket: Fordelning;
  vill?: { fraga: string; blirAv: Val; raknare: Record<Vill, Fordelning> };
  facit?: { ratt: Val | null; vadHande: string };
  exempel?: Val;
};

const JA_NEJ: [string, null, string] = ["Ja", null, "Nej"];
const UPP_NER: [string, string, string] = ["Upp", "Ungefär lika", "Ner"];

/** Vecka 2: skarpa frågor i utkast. Källor och gränsvärden ska kontrolleras av redaktören. */
const VECKA_2: Fraga[] = [
  {
    slug: "flaskhalspengarna-2027-v2", fraga: "Vad föreslår Svenska kraftnät om flaskhalspengarna?", amne: "El",
    forklaring: "Flaskhalspengar är pengar som staten får in när elen kostar olika mycket i olika delar av landet.",
    val: ["Pengar direkt till hushåll", "Något annat", "Inget offentligt förslag"],
    regel: "Avgörs av myndighetens redovisning till regeringen, som ska lämnas senast 14 januari.",
    kalla: "Svenska kraftnät", dag: 14, folket: [40, 60, 100],
    vill: {
      fraga: "Vill du att flaskhalspengarna betalas ut direkt till hushållen?", blirAv: "1",
      raknare: { ja: [36, 44, 40], nej: [2, 6, 32], vet_inte: [2, 10, 28] },
    },
  },
  {
    slug: "elpriset-skane-2027-v2", fraga: "Vad händer med elpriset i Skåne?", amne: "El", val: ["Dyrare", "Ungefär lika", "Billigare"],
    regel: "Veckans snittpris på elbörsen i elområde 4 (SE4) jämfört med veckan före. Lika betyder inom 10 procent.",
    kalla: "Elbörsen, SE4", dag: 17, folket: [100, 60, 40],
  },
  {
    slug: "elpris-over-3-kronor-2027-v2", fraga: "Kostar elen i Stockholm över 3 kr någon gång under veckan?", amne: "El", val: JA_NEJ,
    regel: "Högsta kvartspriset per kilowattimme på elbörsen i elområde 3 (SE3), utan moms.", kalla: "Elbörsen, SE3", dag: 17, folket: [80, 0, 120],
  },
  {
    slug: "nytt-elstod-2027-v2", fraga: "Presenterar regeringen ett nytt elstöd med belopp?", amne: "Politik", val: JA_NEJ,
    regel: "Ja om det finns ett pressmeddelande på regeringen.se med ett angivet belopp till hushåll.", kalla: "regeringen.se", dag: 17, folket: [60, 0, 140],
    vill: {
      fraga: "Vill du att staten ersätter hushåll för höga elpriser?", blirAv: "1",
      raknare: { ja: [50, 0, 70], nej: [5, 0, 55], vet_inte: [5, 0, 15] },
    },
  },
  {
    slug: "regeringspartierna-matning-2027-v2", fraga: "Hur går det för regeringspartierna i nästa väljarmätning?", amne: "Politik", val: UPP_NER,
    regel: "Veckans först publicerade riksmätning jämförs med samma instituts förra. Lika betyder inom 0,5 procentenheter. Kommer ingen mätning stryks raden.",
    kalla: "Mätningens institut", dag: 17, folket: [40, 100, 60],
  },
  {
    slug: "bensinpriset-2027-v2", fraga: "Vad händer med bensinpriset?", amne: "Plånboken", val: ["Upp", "Oförändrat", "Ner"],
    regel: "Listpriset för 95 oktan hos en kedja som anges i förväg, måndag jämfört med söndag.", kalla: "Kedjans prislista (väljs före publicering)", dag: 17, folket: [120, 40, 40],
  },
  {
    slug: "kronan-mot-euron-2027-v2", fraga: "Hur går det för kronan mot euron?", amne: "Plånboken", val: ["Starkare", "Ungefär lika", "Svagare"],
    regel: "Riksbankens kurs på fredagen jämfört med fredagen före. Lika betyder inom 0,5 procent.", kalla: "Riksbanken", dag: 15, folket: [60, 100, 40],
  },
  {
    slug: "stockholmsborsen-2027-v2", fraga: "Hur går det för Stockholmsbörsen?", amne: "Plånboken", val: UPP_NER,
    regel: "Indexet OMXS30 vid stängning på fredagen jämfört med fredagen före. Lika betyder inom 1 procent.", kalla: "Nasdaq Stockholm", dag: 15, folket: [100, 60, 40],
  },
  {
    slug: "kabelskada-ostersjon-2027-v2", fraga: "Bekräftas en ny kabelskada i Östersjön?", amne: "Säkerhet", val: JA_NEJ,
    regel: "Ja om en myndighet i ett Östersjöland bekräftar en skada som upptäckts under veckan.", kalla: "Myndighet i ett Östersjöland", dag: 17, folket: [60, 0, 140],
  },
  {
    slug: "stridsflyg-ostersjon-2027-v2", fraga: "Möter svenskt stridsflyg ryskt flyg över Östersjön?", amne: "Säkerhet", val: JA_NEJ,
    regel: "Ja om Försvarsmakten eller Nato uppger det offentligt före söndag 18.00.", kalla: "Försvarsmakten eller Nato", dag: 17, folket: [120, 0, 80],
  },
  {
    slug: "kallare-an-30-minus-2027-v2", fraga: "Blir det kallare än 30 minusgrader någonstans i Sverige?", amne: "Väder", val: JA_NEJ,
    regel: "Lägsta uppmätta temperatur på någon av SMHI:s officiella stationer under veckan.", kalla: "SMHI", dag: 17, folket: [140, 0, 60],
  },
  {
    slug: "orange-eller-rod-varning-2027-v2", fraga: "Utfärdar SMHI en orange eller röd vädervarning?", amne: "Väder", val: JA_NEJ,
    regel: "Ja om en orange eller röd varning utfärdas någon gång under veckan.", kalla: "SMHI", dag: 17, folket: [100, 0, 100],
  },
  {
    slug: "veckans-etta-pa-svenska-2027-v2", fraga: "Är veckans etta på Sverigetopplistan på svenska?", amne: "Kultur", val: JA_NEJ,
    regel: "Gäller singellistan som publiceras under veckan.", kalla: "Sverigetopplistan", dag: 17, folket: [120, 0, 80],
  },
];

const P = "Påhittat utfall. ";
const pahittad = { kalla: "Påhittad källa", regel: "Påhittad regel, bara för att prova." };

/** Vecka 1: helt påhittad och redan rättad. Exempelstad finns inte. */
const VECKA_1: Fraga[] = [
  { slug: "test-1", fraga: "Vad händer med elpriset i Exempelstad?", amne: "El", val: ["Dyrare", "Ungefär lika", "Billigare"], ...pahittad, dag: 10,
    folket: [100, 60, 40], exempel: "1", facit: { ratt: "1", vadHande: P + "Elen blev dyrare när kylan kom." } },
  { slug: "test-2", fraga: "Kostar elen i Exempelstad över 2 kr någon gång?", amne: "El", val: JA_NEJ, ...pahittad, dag: 10,
    folket: [120, 0, 80], exempel: "1", facit: { ratt: "1", vadHande: P + "Priset gick över gränsen på onsdagen." } },
  { slug: "test-3", fraga: "Vad händer med bensinpriset i Exempelstad?", amne: "Plånboken", val: ["Upp", "Oförändrat", "Ner"], ...pahittad, dag: 10,
    folket: [60, 100, 40], exempel: "1", facit: { ratt: "X", vadHande: P + "Skylten vid macken stod stilla hela veckan." } },
  { slug: "test-4", fraga: "Säger fullmäktige i Exempelstad ja till ny simhall?", amne: "Politik", val: ["Ja", "Skjuts upp", "Nej"], ...pahittad, dag: 7,
    folket: [50, 40, 110], exempel: "1", facit: { ratt: "1", vadHande: P + "Fullmäktige sa ja med två rösters övervikt." },
    vill: { fraga: "Vill du att Exempelstad bygger en ny simhall?", blirAv: "1", raknare: { ja: [45, 25, 70], nej: [2, 10, 28], vet_inte: [3, 5, 12] } } },
  { slug: "test-5", fraga: "Blir Exempelstads budget klar i tid?", amne: "Politik", val: JA_NEJ, ...pahittad, dag: 8,
    folket: [140, 0, 60], exempel: "1", facit: { ratt: "2", vadHande: P + "Budgeten sköts upp till februari." } },
  { slug: "test-6", fraga: "Hur många kommer till Exempelstads medborgarmöte?", amne: "Politik", val: ["Fler än sist", "Ungefär lika", "Färre än sist"], ...pahittad, dag: 6,
    folket: [40, 120, 40], exempel: "X", facit: { ratt: "X", vadHande: P + "Ungefär samma skara som förra gången." } },
  { slug: "test-7", fraga: "Klarar Exempelstads varningssystem testet?", amne: "Säkerhet", val: JA_NEJ, ...pahittad, dag: 9,
    folket: [150, 0, 50], exempel: "1", facit: { ratt: null, vadHande: P + "Testet ställdes in." } },
  { slug: "test-8", fraga: "Öppnar Exempelbron igen före söndag?", amne: "Säkerhet", val: ["Ja", "Bara delvis", "Nej"], ...pahittad, dag: 10,
    folket: [110, 60, 30], exempel: "2", facit: { ratt: "2", vadHande: P + "Bron är fortfarande stängd." } },
  { slug: "test-9", fraga: "Hur går det för exempelkronan?", amne: "Plånboken", val: ["Starkare", "Ungefär lika", "Svagare"], ...pahittad, dag: 8,
    folket: [60, 110, 30], exempel: "X", facit: { ratt: "X", vadHande: P + "Kursen rörde sig knappt." } },
  { slug: "test-10", fraga: "Hur går det för Exempelbörsen?", amne: "Plånboken", val: UPP_NER, ...pahittad, dag: 8,
    folket: [100, 50, 50], exempel: "1", facit: { ratt: "2", vadHande: P + "Börsen slutade veckan lägre." } },
  { slug: "test-11", fraga: "Ligger det snö i Exempelstad på söndag?", amne: "Väder", val: JA_NEJ, ...pahittad, dag: 10,
    folket: [130, 0, 70], exempel: "1", facit: { ratt: "1", vadHande: P + "Fyra centimeter på torget." } },
  { slug: "test-12", fraga: "Blir det kallare än 20 minusgrader i Exempelstad?", amne: "Väder", val: JA_NEJ, ...pahittad, dag: 10,
    folket: [60, 0, 140], exempel: "1", facit: { ratt: "2", vadHande: P + "Som kallast blev det 14 minusgrader." } },
  { slug: "test-13", fraga: "Vilken semla säljer bäst på Exempelkonditoriet?", amne: "Kultur", val: ["Den klassiska", "Pistagesemlan", "Lingonsemlan"], ...pahittad, dag: 10,
    folket: [90, 70, 40], exempel: "X", facit: { ratt: "X", vadHande: P + "Pistage vann med elva semlor." } },
];

const VAL: Val[] = ["1", "X", "2"];

/** Delar ut svaren så att fördelningen stämmer exakt men kupongerna skiljer sig åt. */
function delaUt(f: Fraga, i: number): Val[] {
  const kvar = VAL.flatMap((v, j) => Array<Val>(f.folket[j]!).fill(v));
  if (kvar.length !== ANTAL) throw new Error(`${f.slug}: summan är ${kvar.length}, ska vara ${ANTAL}`);
  const blandad = kvar.map((_, n) => kvar[(n * 77 + i * 31) % ANTAL]!); // 77 och 200 saknar gemensam delare
  if (f.exempel) {
    const plats = blandad.indexOf(f.exempel);
    [blandad[0], blandad[plats]] = [blandad[plats]!, blandad[0]!];
  }
  return blandad;
}

async function laggInKupong(db: Db, vecka: number, lista: Fraga[], ids: string[], publicera: boolean) {
  const [k] = await db.insert(s.kuponger).values({ ar: 2027, vecka, testdata: true, ...veckotider(2027, vecka) }).returning();
  const kupongId = k!.id;
  const svar: (typeof s.trorSvar.$inferInsert)[] = [];
  for (const [i, f] of lista.entries()) {
    const [rad] = await db.insert(s.fragor).values({
      kupongId, nummer: i + 1, slug: f.slug, fraga: f.fraga, forklaring: f.forklaring, amne: f.amne, facitregel: f.regel,
      kalla: f.kalla, avgors: svenskTid(2027, 1, f.dag, 18), villFraga: f.vill?.fraga, villBlirAv: f.vill?.blirAv,
    }).returning();
    const fragaId = rad!.id;
    await db.insert(s.svarsval).values(VAL.flatMap((val, j) => (f.val[j] ? [{ fragaId, val, text: f.val[j] }] : [])));
    delaUt(f, i).forEach((val, n) => svar.push({ deltagareId: ids[n]!, fragaId, val }));
    if (f.vill) {
      const { raknare } = f.vill;
      await db.insert(s.villRaknare).values((Object.keys(raknare) as Vill[]).flatMap((vill) =>
        VAL.flatMap((tror, j) => (f.val[j] ? [{ fragaId, vill, tror, antal: raknare[vill][j]! }] : []))));
    }
    if (f.facit) {
      await db.insert(s.facit).values({ fragaId, ratt: f.facit.ratt, struken: f.facit.ratt === null, vadHande: f.facit.vadHande });
    }
  }
  await db.insert(s.inlamningar).values(ids.map((deltagareId) => ({ deltagareId, kupongId })));
  await db.insert(s.trorSvar).values(svar);
  if (publicera) await db.update(s.kuponger).set({ status: "publicerad" }).where(eq(s.kuponger.id, kupongId));
}

/** Fyller en tom databas. Gör inget om det redan finns kuponger. */
export async function laggInExempeldata(db: Db): Promise<void> {
  await db.transaction(async (tx) => {
    if ((await tx.select({ id: s.kuponger.id }).from(s.kuponger).limit(1)).length > 0) return;
    const ids = [EXEMPELSPELARE, ...Array.from({ length: ANTAL - 1 }, () => randomUUID())];
    await tx.insert(s.deltagare).values(ids.map((id) => ({ id, testdata: true })));
    await laggInKupong(tx, 1, VECKA_1, ids, true);
    await laggInKupong(tx, 2, VECKA_2, ids, false);
  });
}
