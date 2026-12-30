import { runSync } from "@/lib/sync";

/** Anropas bara inifrån, av larmet i worker.mjs. */
export async function GET(req: Request) {
  const secret = (globalThis as { avtal?: { secret?: string } }).avtal?.secret;
  if (!secret || req.headers.get("x-intern") !== secret) return new Response("Finns inte", { status: 404 });
  await runSync({});
  return new Response("klar");
}
