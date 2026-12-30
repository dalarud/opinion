import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { db } from "../../src/lib/db";
import { EON, GRID, refunder, WATCH } from "../import-samples";

/** Testpriser som bara finns i testdatabasen. */
const now = new Date();
async function seed() {
  await db.household.deleteMany(); await db.offer.deleteMany(); await db.cashbackOffer.deleteMany(); await db.spotMonth.deleteMany(); await db.loginAttempt.deleteMany();
  const base = { sourceId: "test", url: "https://example.com", fetchedAt: now };
  await db.offer.createMany({ data: [
    { ...base, id: "t:1", category: "mobil", provider: "Testmobil", name: "10 GB", feeOre: 19900, campaignFeeOre: 4900, campaignMonths: 6, dataGb: 10, newCustomersOnly: true },
    { ...base, id: "t:2", category: "el", provider: "Testel", name: "Kvartspris", feeOre: 2900, energyType: "spot", energyMilli: 3000, noticeDays: 14 },
    { ...base, id: "t:3", category: "el", provider: "E.ON", name: "Rörligt pris", feeOre: 6900, energyType: "spot", energyMilli: 10900, noticeDays: 30 },
  ] });
  await db.cashbackOffer.create({ data: { ...base, id: "t:c", site: "Refunder", provider: "Testmobil", category: "mobil", amountOre: 20000, claimDays: 60, approvalDays: 60 } });
  for (let i = 1; i <= 12; i++) await db.spotMonth.create({ data: { zone: "SE3", month: `2026-${String(i).padStart(2, "0")}`, avgMilli: 60000, days: 28, fetchedAt: now } });
}
async function a11y(page: Page, name: string) {
  await expect(page).toHaveTitle(/Avtalsagenten/); // titeln byts ut efter sidan vid en omladdning
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(r.violations.map((v) => `${name}: ${v.id} ${v.nodes[0].html}`)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), name + " är för bred").toBeLessThanOrEqual(0);
}
test.beforeAll(seed);
test.afterAll(() => db.$disconnect());

test("inget går att nå utan inloggning", async ({ request, page }) => {
  for (const p of ["/", "/avtal", "/data", "/kalender.ics", "/om"]) {
    const r = await request.get(p, { maxRedirects: 0 });
    expect(r.status(), p).toBe(307);
    expect(r.headers().location).toContain("/logga-in");
  }
  expect((await request.get("/api/export")).status()).toBe(401);
  expect((await request.post("/api/import", { data: { news: true }, headers: { authorization: "Bearer fel" } })).status()).toBe(401);
  await page.goto("/");
  await a11y(page, "logga in");
  await page.getByLabel("Lösenord till appen").fill("gissning");
  await page.getByRole("button", { name: "Logga in" }).click();
  await expect(page.getByText("Fel lösenord")).toBeVisible();
});

test("från inloggning till hämtade avtal, förslag, byte, cashback och radering", async ({ page, request }) => {
  await page.goto("/");
  await page.getByLabel("Lösenord till appen").fill("testlosenord");
  await page.getByRole("button", { name: "Logga in" }).click();
  await expect(page).toHaveURL(/start/);
  await a11y(page, "start");
  await page.getByRole("button", { name: "Fortsätt" }).click();
  await expect(page.getByText("Välj elområde").last()).toBeVisible();
  await page.getByLabel("Var bor du?").selectOption("SE3");
  await page.getByLabel("Hur bor du?").selectOption("hus");
  await page.getByLabel(/medlem hos Refunder/).check();
  await page.getByRole("button", { name: "Fortsätt" }).click();
  await expect(page).toHaveURL(/hamta/);

  // Mejlskriptets väg in.
  await page.getByRole("button", { name: "Skapa mitt skript" }).click();
  const script = await page.getByLabel("Skriptet").inputValue();
  await a11y(page, "hämta");
  const key = script.match(/KEY = "(.+?)"/)![1];
  const send = async (data: unknown) => { const r = await request.post("/api/import", { data, headers: { authorization: `Bearer ${key}` } }); expect(r.status()).toBe(200); return r.json(); };
  const m = (id: string, date: string, from: string, subject: string, text: string) => ({ id, date: date + "T08:00:00Z", from, subject, text, files: [] });
  const messages = [
    m("1", "2026-10-17", "support@refunder.se", "Din cashback har registrerats", refunder("E.ON", "500")),
    m("2", "2026-10-17", "noreply@signering.example", "Nytt elavtal", EON),
    m("3", "2026-11-05", "natet@example.com", "Bekräftelse", GRID),
    m("4", "2026-11-05", "support@refunder.se", "Din cashback har blivit godkänd", refunder("E.ON", "500")),
    m("5", "2026-03-01", "noreply@hallon.se", "Bekräftelse på din beställning", WATCH),
  ];
  expect(await send({ messages })).toEqual({ found: 5 });
  expect(await send({ messages })).toEqual({ found: 0 });
  expect(await send({ check: ["1", "ny"] })).toEqual({ need: ["ny"] });
  const eon = await db.contract.findFirstOrThrow({ where: { provider: "E.ON" }, include: { claims: true } });
  expect(eon).toMatchObject({ feeOre: 6900, campaignFeeOre: 0, startDate: new Date("2026-11-29"), campaignUntil: new Date("2027-05-29"), energyMilli: 10900 });
  expect(eon.note).toContain("Elpriskollen");
  expect(eon.claims).toMatchObject([{ status: "GODKAND", amountOre: 50000 }]);

  // Klistra in själv.
  await page.goto("/hamta");
  await page.getByLabel(/klistra in texten/).fill("Hej, här är inget avtal");
  await page.getByRole("button", { name: "Läs avtalet" }).click();
  await expect(page.getByText(/hittade inget nytt avtal/)).toBeVisible();

  await page.goto("/avtal?ny=mobil");
  await page.getByLabel("Operatör").fill("4111 1111 1111 1111");
  await page.getByLabel(/Ordinarie pris per månad/).fill("299");
  await page.getByLabel(/Surf du behöver/).fill("8");
  await page.getByRole("button", { name: "Spara avtalet" }).click();
  await expect(page.getByText(/Skriv aldrig kortnummer/).last()).toBeVisible();
  await page.getByLabel("Operatör").fill("Gammeltel");
  await a11y(page, "nytt avtal");
  await page.getByRole("button", { name: "Spara avtalet" }).click();
  await expect(page.locator("summary", { hasText: "Gammeltel" })).toBeVisible();

  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Så mycket mer kan du få över");
  await expect(page.getByText("Jämförs inte")).toBeVisible();
  await expect(page.getByText(/10.000 kWh, men det är en gissning/)).toBeVisible();
  await a11y(page, "översikt");
  await page.getByLabel(/Årsförbrukning/).fill("8 000");
  await page.getByRole("button", { name: "Spara" }).click();
  await expect(page.getByText("gissning")).toHaveCount(0);

  // Mejlet som skriptet skickar till användaren, bara en gång.
  const news = await send({ news: true });
  expect(news.mail.text).toContain("Testmobil");
  expect(news.mail.text).toContain("Ta ut godkänd cashback");
  await send({ sent: true });
  expect(await send({ news: true })).toEqual({ mail: null });

  await page.getByRole("link", { name: /Min mobil.*Testmobil/s }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Byt till Testmobil");
  for (const t of ["Färdigt meddelande", "Risker", "Uträkningen", "säga upp avtalet själv"]) await page.locator("summary", { hasText: t }).first().click();
  await expect(page.getByText(/Jag har hittat ett annat erbjudande/)).toBeVisible();
  await a11y(page, "förslag");
  await page.getByRole("link", { name: "Gör bytet" }).click();
  await page.getByLabel(/Ta en skärmbild/).check();
  await a11y(page, "guide");
  await page.getByLabel("Ordernummer").fill("A-123");
  await page.getByRole("button", { name: "Jag har beställt" }).click();
  await expect(page.getByText("Bytet är sparat")).toBeVisible();
  await page.locator("summary", { hasText: "Testmobil" }).click();
  await a11y(page, "avtal");

  await page.goto("/kalender");
  await expect(page.getByText(/Kampanjpriset slutar/).first()).toBeVisible();
  await expect(page.getByText(/Anmäl saknad cashback/)).toBeVisible();
  await a11y(page, "kalender");
  expect(await (await page.request.get("/kalender.ics")).text()).toContain("BEGIN:VEVENT");

  await page.goto("/cashback");
  await page.getByRole("button", { name: "Markera allt godkänt" }).click();
  await expect(page.getByRole("button", { name: "Markera allt godkänt" })).toHaveCount(0);
  const card = page.locator("section", { hasText: "Testmobil" });
  await card.getByText("Uppdatera").click();
  await card.getByLabel("Status").selectOption("UTEBLIVEN");
  await card.getByRole("button", { name: "Spara" }).click();
  await expect(page.getByText(/75 % chans/)).toBeVisible(); // (1+8)/(2+10)
  await expect(page.getByText("Ordernummer: A-123")).toBeVisible();
  await a11y(page, "cashback");

  await page.goto("/jamfor");
  await page.getByLabel("Vad sparar du på?").fill("Eget");
  await page.getByLabel(/Besparing per år/).fill("3000");
  await page.getByRole("button", { name: "Lägg till" }).click();
  await expect(page.getByText(/Du sparar redan|Planen ger troligen/)).toBeVisible();
  for (const p of ["/jamfor", "/data", "/installningar", "/om", "/offline", "/mer"]) { await page.goto(p); await a11y(page, p); }

  await page.goto("/data");
  await page.locator("summary", { hasText: "Importera" }).click();
  const csv = "kategori;leverantor;namn;manadsavgift;surf_gb;nykund;lank\nmobil;Csvtel;20 GB;149;20;nej;https://example.com";
  await page.getByLabel("CSV-fil").setInputFiles({ name: "x.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await page.getByRole("button", { name: "Importera" }).click();
  await expect(page.getByText("1 erbjudanden importerades")).toBeVisible();

  const raw = await (await page.request.get("/api/export")).text();
  expect(raw).not.toContain("importHash");
  expect(raw).not.toContain("735 000");
  const dump = JSON.parse(raw);
  expect(dump.household.contracts).toHaveLength(4);
  expect(dump.egnaErbjudanden).toHaveLength(1);
  await page.goto("/installningar");
  await page.getByLabel(/Skriv RADERA/).fill("radera");
  await page.getByRole("button", { name: "Radera allt" }).click();
  await expect(page).toHaveURL(/start/);
  expect(await Promise.all([db.household.count(), db.contract.count(), db.cashbackClaim.count(), db.card.count(), db.importedMail.count()])).toEqual([0, 0, 0, 0, 0]);
});
