import type { NextConfig } from "next";
const config: NextConfig = {
  // Docker behöver ett fristående paket. Netlify bygger sitt eget.
  output: process.env.NETLIFY ? undefined : "standalone", poweredByHeader: false, serverExternalPackages: ["@prisma/client", "nodemailer"],
  experimental: { serverActions: { bodySizeLimit: "5mb" } },
  async headers() {
    return [{ source: "/(.*)", headers: [{ key: "X-Content-Type-Options", value: "nosniff" }, { key: "X-Frame-Options", value: "DENY" }, { key: "Referrer-Policy", value: "same-origin" }, { key: "Strict-Transport-Security", value: "max-age=31536000" }] }];
  },
};
export default config;
