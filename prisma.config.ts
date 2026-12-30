import { existsSync } from "node:fs";
import { defineConfig } from "prisma/config";

if (!process.env.DATABASE_URL && existsSync(".env")) process.loadEnvFile(".env");
// Netlify läser samma mapp vid publicering. Därför finns bara en uppsättning migreringar.
export default defineConfig({ schema: "prisma/schema.prisma", migrations: { path: "netlify/database/migrations" } });
