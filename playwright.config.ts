import { defineConfig, devices } from "@playwright/test";
const DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgresql://avtal:avtal@localhost:5432/avtal_test";
if (!/test/.test(DATABASE_URL)) throw new Error("Testerna tömmer databasen. Namnet måste innehålla test.");
process.env.DATABASE_URL = DATABASE_URL;
export default defineConfig({
  testDir: "tests/e2e", workers: 1, timeout: 60_000, reporter: "list",
  use: { actionTimeout: 10_000, ...devices["Pixel 7"], baseURL: "http://localhost:3100", locale: "sv-SE", timezoneId: "Europe/Stockholm" },
  webServer: { command: "npx prisma migrate deploy && npx next dev -p 3100", url: "http://localhost:3100/manifest.webmanifest", reuseExistingServer: false, env: { DATABASE_URL, AUTO_SYNC: "off", APP_PASSWORD: "testlosenord", ALLOW_NO_PASSWORD: "" } },
});
