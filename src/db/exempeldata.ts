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

const pahittad = { kalla: "Påhittad källa", regel: "Påhittad regel, bara för att prova." };

/** Vecka 1: helt påhittad och redan rättad. Exempelstad finns inte. */
const VECKA_1: Fraga[] = [
  { slug: "test-1", fraga: "Vad händer med elpriset i Exempelstad?", amne: "El", val: ["Dyrare", "Ungefär lika", "Billigare"], ...pahittad, dag: 10,
    folket: [100, 60, 40], exempel: "1", facit: { ratt: "1", vadHande: "Elen blev dyrare när kylan kom. Snittpriset för veckan låg 18 procent över veckan före. Dyrast var det på onsdagen." } },
  { slug: "test-2", fraga: "Kostar elen i Exempelstad över 2 kr någon gång?", amne: "El", val: JA_NEJ, ...pahittad, dag: 10,
    folket: [120, 0, 80], exempel: "1", facit: { ratt: "1", vadHande: "Priset gick över gränsen på onsdagen. Som mest kostade elen 2,14 kronor per kilowattimme. Resten av veckan höll den sig under två kronor." } },
  { slug: "test-3", fraga: "Vad händer med bensinpriset i Exempelstad?", amne: "Plånboken", val: ["Upp", "Oförändrat", "Ner"], ...pahittad, dag: 10,
    folket: [60, 100, 40], exempel: "1", facit: { ratt: "X", vadHande: "Skylten vid macken stod stilla hela veckan. Priset var detsamma på måndagen som på söndagen." } },
  { slug: "test-4", fraga: "Säger fullmäktige i Exempelstad ja till ny simhall?", amne: "Politik", val: ["Ja", "Skjuts upp", "Nej"], ...pahittad, dag: 7,
    folket: [50, 40, 110], exempel: "1", facit: { ratt: "1", vadHande: "Fullmäktige sa ja med två rösters övervikt. Bygget ska börja till hösten. Kostnaden får vara högst 90 miljoner kronor." },
    vill: { fraga: "Vill du att Exempelstad bygger en ny simhall?", blirAv: "1", raknare: { ja: [45, 25, 70], nej: [2, 10, 28], vet_inte: [3, 5, 12] } } },
  { slug: "test-5", fraga: "Blir Exempelstads budget klar i tid?", amne: "Politik", val: JA_NEJ, ...pahittad, dag: 8,
    folket: [140, 0, 60], exempel: "1", facit: { ratt: "2", vadHande: "Budgeten sköts upp till februari. Fullmäktige ville först få fram nya siffror för skolan. Tills vidare gäller förra årets budget." } },
  { slug: "test-6", fraga: "Hur många kommer till Exempelstads medborgarmöte?", amne: "Politik", val: ["Fler än sist", "Ungefär lika", "Färre än sist"], ...pahittad, dag: 6,
    folket: [40, 120, 40], exempel: "X", facit: { ratt: "X", vadHande: "Ungefär samma skara som förra gången. 64 personer kom, mot 61 vid det förra mötet." } },
  { slug: "test-7", fraga: "Klarar Exempelstads varningssystem testet?", amne: "Säkerhet", val: JA_NEJ, ...pahittad, dag: 9,
    folket: [150, 0, 50], exempel: "1", facit: { ratt: null, vadHande: "Testet ställdes in. Därför går det inte att säga om systemet klarar det. Raden räknas inte för någon." } },
  { slug: "test-8", fraga: "Öppnar Exempelbron igen före söndag?", amne: "Säkerhet", val: ["Ja", "Bara delvis", "Nej"], ...pahittad, dag: 10,
    folket: [110, 60, 30], exempel: "2", facit: { ratt: "2", vadHande: "Bron är fortfarande stängd. Reparationen har dragit ut på tiden. Ett nytt datum är inte satt." } },
  { slug: "test-9", fraga: "Hur går det för exempelkronan?", amne: "Plånboken", val: ["Starkare", "Ungefär lika", "Svagare"], ...pahittad, dag: 8,
    folket: [60, 110, 30], exempel: "X", facit: { ratt: "X", vadHande: "Kursen rörde sig knappt. Skillnaden mellan fredagarna var 0,2 procent." } },
  { slug: "test-10", fraga: "Hur går det för Exempelbörsen?", amne: "Plånboken", val: UPP_NER, ...pahittad, dag: 8,
    folket: [100, 50, 50], exempel: "1", facit: { ratt: "2", vadHande: "Börsen slutade veckan lägre. Indexet föll 1,8 procent från fredag till fredag." } },
  { slug: "test-11", fraga: "Ligger det snö i Exempelstad på söndag?", amne: "Väder", val: JA_NEJ, ...pahittad, dag: 10,
    folket: [130, 0, 70], exempel: "1", facit: { ratt: "1", vadHande: "Fyra centimeter på torget. Mätningen gjordes klockan sju på söndagsmorgonen." } },
  { slug: "test-12", fraga: "Blir det kallare än 20 minusgrader i Exempelstad?", amne: "Väder", val: JA_NEJ, ...pahittad, dag: 10,
    folket: [60, 0, 140], exempel: "1", facit: { ratt: "2", vadHande: "Som kallast blev det 14 minusgrader. Det var natten mot torsdag." } },
  { slug: "test-13", fraga: "Vilken semla säljer bäst på Exempelkonditoriet?", amne: "Kultur", val: ["Den klassiska", "Pistagesemlan", "Lingonsemlan"], ...pahittad, dag: 10,
    folket: [90, 70, 40], exempel: "X", facit: { ratt: "X", vadHande: "Pistage vann med elva semlor. Den klassiska kom tvåa. Lingonsemlan sålde slut, men bara för att det fanns fyra." } },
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
    if (f.slug === "test-4") {
      await db.insert(s.uppfoljningar).values({ fragaId, datum: "2027-01-09", text: "Beslutet har överklagats. Bygget kan inte börja innan domstolen har sagt sitt." });
    }
    if (f.facit) {
      await db.insert(s.facit).values({ fragaId, ratt: f.facit.ratt, struken: f.facit.ratt === null, vadHande: f.facit.vadHande });
    }
  }
  await db.insert(s.inlamningar).values(ids.map((deltagareId) => ({ deltagareId, kupongId })));
  await db.insert(s.trorSvar).values(svar);
  if (publicera) await db.update(s.kuponger).set({ status: "publicerad" }).where(eq(s.kuponger.id, kupongId));
}

type Lofte = typeof s.loften.$inferInsert;

const testa = { person: "Testa Testsson", roll: "kommunalråd i Exempelstad", kalla: "Påhittad källa", testdata: true, publicering: "publicerad" } satisfies Partial<Lofte>;
const prova = { ...testa, person: "Prova Provén", roll: "oppositionsråd i Exempelstad" } satisfies Partial<Lofte>;

const LOFTEN: Lofte[] = [
  {
    slug: "kristersson-flaskhalsintakterna", person: "Ulf Kristersson", roll: "statsminister", parti: "M", sida: "regering", amne: "El",
    lofte: "Vi kommer använda dem för att kompensera svenska företag och hushåll.", arCitat: true,
    datum: "2026-12-21", kalla: "TV4",
    kallaUrl: "https://www.tv4.se/artikel/2aCjJy8lwvF6pipTFUhe4/kristerssons-beskedet-till-elkonsumenter-manga-tiotals-miljarder-aer-saekrade",
    kriterium: "Regeringen beslutar att en del av flaskhalsintäkterna ska betalas ut till både hushåll och företag.",
    senast: "2027-06-30",
    anteckning: "Ordalydelsen är kontrollerad mot TV4. Kriteriet och slutdatumet är förslag, för statsministern angav inget datum för utbetalningen. Bestäm båda före publicering.",
  },
  { ...testa, slug: "test-lofte-1", amne: "Politik", lofte: "Simhallen ska få sitt ja före sista januari.", arCitat: true, datum: "2026-10-02",
    kriterium: "Fullmäktige fattar beslut om att bygga.", senast: "2027-01-31", status: "infriat", avgjort: "2027-01-07", motivering: "Fullmäktige sa ja den 7 januari." },
  { ...testa, slug: "test-lofte-2", amne: "Politik", lofte: "Budgeten är klar innan julgranarna åker ut.", arCitat: true, datum: "2026-11-12",
    kriterium: "Fullmäktige antar budgeten senast 8 januari.", senast: "2027-01-08", status: "inte_infriat", avgjort: "2027-01-08", motivering: "Beslutet sköts upp till februari.",
    svar: "Vi valde att vänta för att få rätt siffror för skolan." },
  { ...testa, slug: "test-lofte-3", amne: "Säkerhet", lofte: "Exempelbron öppnar för all trafik före årsskiftet.", arCitat: false, datum: "2026-09-15",
    kriterium: "Bron är öppen för bilar, cyklar och gående.", senast: "2026-12-31", status: "inte_infriat", avgjort: "2027-01-02", motivering: "Bron var fortfarande stängd vid årsskiftet." },
  { ...testa, slug: "test-lofte-4", amne: "Plånboken", lofte: "Ingen avgift i förskolan ska höjas under hösten.", arCitat: false, datum: "2026-08-20",
    kriterium: "Kommunens taxa är oförändrad till och med december.", senast: "2026-12-31", status: "infriat", avgjort: "2027-01-02", motivering: "Taxan var densamma hela hösten." },
  { ...testa, slug: "test-lofte-5", amne: "Kultur", lofte: "Biblioteket ska ha öppet varje kväll och varje helg.", arCitat: true, datum: "2026-08-20",
    kriterium: "Öppet minst till 19 alla dagar i veckan.", senast: "2026-11-30", status: "delvis", avgjort: "2026-12-01", motivering: "Kvällarna blev av, men inte söndagarna." },
  { ...testa, slug: "test-lofte-6", amne: "El", lofte: "Alla gatlyktor ska vara bytta till våren.", arCitat: true, datum: "2026-12-03",
    kriterium: "Kommunen redovisar att alla lyktor är bytta.", senast: "2027-03-31" },
  { ...prova, slug: "test-lofte-7", amne: "Politik", lofte: "Vi lägger fram ett eget förslag om skolmaten före sportlovet.", arCitat: true, datum: "2026-12-10",
    kriterium: "Ett skriftligt förslag lämnas in till fullmäktige.", senast: "2027-02-19" },
  { ...prova, slug: "test-lofte-8", amne: "Säkerhet", lofte: "Partiet ska besöka alla räddningstjänstens stationer under hösten.", arCitat: false, datum: "2026-09-01",
    kriterium: "Besök på alla fyra stationerna är dokumenterade.", senast: "2026-12-31", status: "gar_inte_att_avgora", avgjort: "2027-01-04", motivering: "Det finns ingen offentlig redovisning av besöken." },
];

/** Fyller en tom databas. Gör inget om det redan finns kuponger. */
export async function laggInExempeldata(db: Db): Promise<void> {
  await db.transaction(async (tx) => {
    if ((await tx.select({ id: s.kuponger.id }).from(s.kuponger).limit(1)).length > 0) return;
    const ids = [EXEMPELSPELARE, ...Array.from({ length: ANTAL - 1 }, () => randomUUID())];
    await tx.insert(s.deltagare).values(ids.map((id) => ({ id, testdata: true })));
    await laggInKupong(tx, 1, VECKA_1, ids, true);
    await laggInKupong(tx, 2, VECKA_2, ids, false);
    const [rad1] = await tx.select({ id: s.fragor.id }).from(s.fragor).where(eq(s.fragor.slug, "flaskhalspengarna-2027-v2"));
    await tx.insert(s.loften).values(LOFTEN.map((l) => (l.parti ? { ...l, fragaId: rad1!.id } : l)));
  });
}
