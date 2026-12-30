// Ingången hos Cloudflare. Hela appen och databasen ligger i ett enda Durable Object med lagring i EU.
import { DurableObject } from "cloudflare:workers";
import next from "./.open-next/worker.js";
import files from "./.open-next/assets.json";
import { sqlFrom } from "./src/lib/sqlite";

// Cloudflares lokala motor saknar val av region, därför LOCAL.
const eu = (env, name) => {
  const ns = env.LOCAL ? env[name] : env[name].jurisdiction("eu");
  return ns.get(ns.idFromName("app"));
};

export class App extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    const run = (query, args) => {
      const c = ctx.storage.sql.exec(query, ...args);
      return { columns: c.columnNames, rows: [...c.raw()] };
    };
    this.secret = crypto.randomUUID();
    // Läses av src/lib/db.ts, src/lib/sync.ts, src/sources/http.ts och src/app/api/cron.
    globalThis.avtal = {
      sql: sqlFrom(run),
      secret: this.secret,
      kick: () => ctx.waitUntil(this.kick()),
      fetch: (url, init) => eu(env, "OUT").fetch(url, init),
    };
  }
  fetch(request) {
    return next.fetch(request, this.env, this.ctx);
  }
  async kick() {
    await this.ctx.storage.setAlarm(Date.now());
  }
  async alarm() {
    const r = await next.fetch(new Request("https://intern/api/cron", { headers: { "x-intern": this.secret } }), this.env, this.ctx);
    console.log("Hämtning", r.status, await r.text());
  }
}

/** Hämtar en sida åt appen. Varje anrop har en egen kvot. */
export class Out extends DurableObject {
  fetch(request) {
    return fetch(request);
  }
}

/** Stilar, skript och ikoner. Namnen under _next/static byts när innehållet ändras. */
function file(request) {
  const path = new URL(request.url).pathname;
  const f = Object.hasOwn(files, path) && files[path];
  if (!f || !["GET", "HEAD"].includes(request.method)) return null;
  const headers = { "content-type": f.type, etag: f.tag, "x-content-type-options": "nosniff", "cache-control": path.startsWith("/_next/static/") ? "public, max-age=31536000, immutable" : "no-cache" };
  if (request.headers.get("if-none-match") === f.tag) return new Response(null, { status: 304, headers });
  return new Response(Buffer.from(f.data, "base64"), { headers });
}

export default {
  fetch: (request, env) => file(request) ?? eu(env, "APP").fetch(request),
  scheduled: (_, env) => eu(env, "APP").kick(),
};
