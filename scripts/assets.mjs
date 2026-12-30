// Packar stilar, skript och ikoner i appen, så att de publiceras tillsammans med den.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
const root = ".open-next/assets";
const types = { js: "text/javascript; charset=utf-8", css: "text/css; charset=utf-8", png: "image/png", ico: "image/x-icon", svg: "image/svg+xml", woff2: "font/woff2", json: "application/json", txt: "text/plain; charset=utf-8" };
const files = {};
for (const f of readdirSync(root, { recursive: true })) {
  if (!statSync(`${root}/${f}`).isFile() || f.startsWith("_headers") || f === "BUILD_ID") continue;
  const data = readFileSync(`${root}/${f}`);
  files["/" + f] = { type: types[f.split(".").pop()] ?? "application/octet-stream", tag: `"${createHash("sha256").update(data).digest("hex").slice(0, 16)}"`, data: data.toString("base64") };
}
writeFileSync(".open-next/assets.json", JSON.stringify(files));
console.log(`${Object.keys(files).length} filer packade`);
