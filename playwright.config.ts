import { defineConfig, devices } from "@playwright/test";
const DATABASE_FILE = "data/test.db"; // töms av testerna
process.env.DATABASE_FILE = DATABASE_FILE;
export default defineConfig({
  testDir: "tests/e2e", workers: 1, timeout: 60_000, reporter: "list",
  use: { actionTimeout: 10_000, ...devices["Pixel 7"], baseURL: "http://localhost:3100", locale: "sv-SE", timezoneId: "Europe/Stockholm" },
  webServer: { command: "npx next dev -p 3100", url: "http://localhost:3100/manifest.webmanifest", reuseExistingServer: false, env: { DATABASE_FILE, AUTO_SYNC: "off", APP_PASSWORD: "testlosenord", ALLOW_NO_PASSWORD: "" } },
});
