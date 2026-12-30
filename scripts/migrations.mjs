// Packar ihop prisma/migrations till en fil som följer med appen, även till Cloudflare.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
const dir = "prisma/migrations";
const list = readdirSync(dir).filter((n) => /^\d/.test(n)).sort().map((name) => ({
  name, sql: readFileSync(`${dir}/${name}/migration.sql`, "utf8").replace(/^--.*$/gm, "").split(/;\s*$/m).map((s) => s.trim()).filter(Boolean),
}));
writeFileSync("src/lib/migrations.json", JSON.stringify(list, null, 1) + "\n");
