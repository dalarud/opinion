import type { NextConfig } from "next";

const config: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
  outputFileTracingIncludes: { "/**": ["./drizzle/**", "./src/assets/**"] },
  devIndicators: false,
  poweredByHeader: false,
};

export default config;
