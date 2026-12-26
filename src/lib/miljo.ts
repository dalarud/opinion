/**
 * Testläge = ingen riktig databas. Då används en lokal PGlite-databas med
 * exempeldata, utkast går att spela och klockan står still så att det alltid
 * finns en öppen kupong. Testläge kan aldrig slås på när DATABASE_URL finns.
 */
export function testlage(): boolean {
  if (process.env.DATABASE_URL) return false;
  return process.env.NODE_ENV !== "production" || process.env.TESTLAGE === "1";
}

const STANDARDKLOCKA = "2027-01-10T20:30:00+01:00";

export function nu(): Date {
  return testlage() ? new Date(process.env.TESTKLOCKA ?? STANDARDKLOCKA) : new Date();
}
