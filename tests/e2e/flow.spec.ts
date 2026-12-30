import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { PrismaClient } from "@prisma/client";

/** Testpriser som bara finns i testdatabasen. */
const db = new PrismaClient();
const now = new Date();
async function seed() {
  await db.household.deleteMany(); await db.offer.deleteMany(); await db.cashbackOffer.deleteMany(); await db.spotMonth.deleteMany();
  const base = { sourceId: "test", url: "https://example.com", fetchedAt: now };
  await db.offer.createMany({ data: [
    { ...base, id: "t:1", category: "mobil", provider: "Testmobil", name: "10 GB", feeOre: 19900, campaignFeeOre: 4900, campaignMonths: 6, dataGb: 10, newCustomersOnly: true },
    { ...base, id: "t:2", category: "el", provider: "Testel", name: "Kvartspris", feeOre: 2900, energyType: "spot", energyMilli: 7000, noticeDays: 14 },
  ] });
  await db.cashbackOffer.create({ data: { ...base, id: "t:c", site: "Refunder", provider: "Testmobil", category: "mobil", amountOre: 20000, claimDays: 60, approvalDays: 60 } });
  for (let i = 1; i <= 12; i++) await db.spotMonth.create({ data: { zone: "SE3", month: `2026-${String(i).padStart(2, "0")}`, avgMilli: 60000, days: 28, fetchedAt: now } });
}
async function a11y(page: Page, name: string) {
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(r.violations.map((v) => `${name}: ${v.id} ${v.nodes[0].html}`)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), name + " är för bred").toBeLessThanOrEqual(0);
}
test.beforeAll(seed);
test.afterAll(() => db.$disconnect());

test("från start till plan, byte, cashback och radering", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/start/);
  await a11y(page, "steg 1");
  await page.getByRole("button", { name: "Nästa" }).click();
  await expect(page.getByText("Välj elområde")).toBeVisible();
  await page.getByLabel("Elområde").selectOption("SE3");
  await page.getByLabel(/Årsförbrukning/).fill("2 000");
  await page.getByRole("button", { name: "Nästa" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  await page.getByLabel("Elbolag").fill("Gammel El");
  await page.getByLabel(/^Påslag/).fill("12,5");
  await page.getByLabel(/^Månadsavgift/).fill("59");
  await a11y(page, "steg 2");
  await page.getByRole("button", { name: "Nästa" }).click();
  await page.getByLabel("Operatör").fill("Gammeltel");
  await page.getByLabel(/Ordinarie pris per månad/).fill("299");
  await page.getByLabel(/Surf du behöver/).fill("8");
  await a11y(page, "steg 3");
  await page.getByRole("button", { name: "Nästa" }).click();
  await page.getByLabel(/medlem hos Refunder/).check();
  await page.getByLabel(/Kort som ger bonus/).fill("4111 1111 1111 1111");
  await page.getByLabel(/Bonus på köp/).fill("1");
  await a11y(page, "steg 4");
  await page.getByRole("button", { name: "Nästa" }).click();
  await a11y(page, "steg 5");
  await page.getByRole("button", { name: "Visa min plan" }).click();
  await expect(page.getByText(/Skriv aldrig kortnummer/).last()).toBeVisible();
  await page.getByRole("button", { name: "Tillbaka" }).click();
  await page.getByLabel(/Kort som ger bonus/).fill("Bonuskortet");
  await page.getByRole("button", { name: "Nästa" }).click();
  await page.getByRole("button", { name: "Visa min plan" }).click();

  await expect(page.getByRole("heading", { level: 1 })).toContainText("mer över på 24 månader");
  await expect(page.getByRole("heading", { name: /Testmobil, 10 GB/ })).toBeVisible();
  await page.locator("summary", { hasText: "uträkningen" }).first().click();
  await page.locator("summary", { hasText: "Villkor och risker" }).first().click();
  await a11y(page, "plan");

  await page.locator("section", { hasText: "Testmobil" }).getByRole("link", { name: "Gör bytet" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Byt till Testmobil");
  await page.getByLabel(/Ta en skärmbild/).check();
  await a11y(page, "guide");
  await page.getByLabel("Ordernummer").fill("A-123");
  await page.getByRole("button", { name: "Jag har beställt" }).click();
  await expect(page.getByText("Bytet är sparat")).toBeVisible();
  await expect(page.getByRole("heading", { name: /Testmobil/ })).toBeVisible();
  await a11y(page, "avtal");

  await page.goto("/kalender");
  await expect(page.getByText(/Kampanjpriset slutar/)).toBeVisible();
  await expect(page.getByText(/Anmäl saknad cashback/)).toBeVisible();
  await a11y(page, "kalender");
  const ics = await (await page.request.get("/kalender.ics")).text();
  expect(ics).toContain("BEGIN:VEVENT");

  await page.goto("/cashback");
  await page.getByText("Uppdatera").click();
  await page.getByLabel("Status").selectOption("UTEBLIVEN");
  await page.getByRole("button", { name: "Spara" }).click();
  await expect(page.getByText(/73 % chans/)).toBeVisible(); // (0+8)/(1+10)
  await expect(page.getByText("Ordernummer: A-123")).toBeVisible();
  await a11y(page, "cashback");

  await page.goto("/jamfor");
  await page.getByLabel("Vad sparar du på?").fill("Eget");
  await page.getByLabel(/Besparing per år/).fill("3000");
  await page.getByRole("button", { name: "Lägg till" }).click();
  await expect(page.getByText(/Du sparar redan|Planen ger troligen/)).toBeVisible();
  await a11y(page, "jämför");

  for (const p of ["/data", "/installningar", "/om", "/offline"]) { await page.goto(p); await a11y(page, p); }

  await page.goto("/data");
  await page.locator("summary", { hasText: "Importera" }).click();
  const csv = "kategori;leverantor;namn;manadsavgift;surf_gb;nykund;lank\nmobil;Csvtel;20 GB;149;20;nej;https://example.com";
  await page.getByLabel("CSV-fil").setInputFiles({ name: "x.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await page.getByRole("button", { name: "Importera" }).click();
  await expect(page.getByText("1 erbjudanden importerades")).toBeVisible();

  const dump = await (await page.request.get("/api/export")).json();
  expect(dump.household.contracts).toHaveLength(3);
  expect(dump.egnaErbjudanden).toHaveLength(1);
  await page.goto("/installningar");
  await page.getByLabel(/Skriv RADERA/).fill("radera");
  await page.getByRole("button", { name: "Radera allt" }).click();
  await expect(page).toHaveURL(/start/);
  expect(await Promise.all([db.household.count(), db.contract.count(), db.cashbackClaim.count(), db.card.count()])).toEqual([0, 0, 0, 0]);
});
