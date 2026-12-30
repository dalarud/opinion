const AGENT = "Avtalsagenten/1.0 (personligt bruk)";
/** Hos Cloudflare går hämtningarna genom ett eget objekt, se worker.mjs. */
const send: typeof fetch = (url, init) => ((globalThis as { avtal?: { fetch?: typeof fetch } }).avtal?.fetch ?? fetch)(url, init);
const robots = new Map<string, Promise<string[][]>>();

/** Regler i robots.txt för alla robotar, som [typ, sökväg]. */
export function parseRobots(text: string): string[][] {
  const rules: string[][] = [];
  let applies = false;
  let inRules = false;
  for (const raw of text.split("\n")) {
    const line = raw.replace(/#.*/, "").trim();
    const m = line.match(/^([a-z-]+)\s*:\s*(.*)$/i);
    if (!m) continue;
    const key = m[1].toLowerCase();
    if (key === "user-agent") {
      if (inRules) { applies = false; inRules = false; }
      if (m[2].trim() === "*") applies = true;
    } else if (key === "allow" || key === "disallow") {
      inRules = true;
      if (applies && m[2]) rules.push([key, m[2].trim()]);
    }
  }
  return rules;
}

export function allowed(rules: string[][], path: string): boolean {
  let best = ["allow", ""];
  for (const [type, pattern] of rules) {
    const re = new RegExp("^" + pattern.split("*").map((p) => p.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*").replace(/\\\$$/, "$"));
    if (re.test(path) && (pattern.length > best[1].length || (pattern.length === best[1].length && type === "allow")))
      best = [type, pattern];
  }
  return best[0] === "allow";
}

async function rulesFor(origin: string): Promise<string[][]> {
  const res = await send(origin + "/robots.txt", { headers: { "user-agent": AGENT }, signal: AbortSignal.timeout(20_000) });
  if (res.status === 404 || res.status === 410) return [];
  if (!res.ok) throw new Error(`${origin} svarade ${res.status} på robots.txt. Vi hämtar inget därifrån.`);
  return parseRobots(await res.text());
}

/** Samma kontroll av robots.txt gäller både sidor och öppna prisunderlag. */
export async function get(url: string, form?: Record<string, string>): Promise<string> {
  const u = new URL(url);
  if (!robots.has(u.origin)) {
    const p = rulesFor(u.origin);
    robots.set(u.origin, p);
    // Läs om vid nästa körning, och direkt om det misslyckades.
    p.catch(() => robots.delete(u.origin));
    setTimeout(() => robots.delete(u.origin), 3_600_000).unref?.();
  }
  if (!allowed(await robots.get(u.origin)!, u.pathname + u.search)) throw new Error(`robots.txt tillåter inte ${url}`);
  const res = await send(url, {
    headers: { "user-agent": AGENT }, signal: AbortSignal.timeout(20_000),
    ...(form ? { method: "POST", body: new URLSearchParams(form) } : {}),
  });
  if (!res.ok) throw new Error(`${u.host} svarade ${res.status}`);
  return res.text();
}

export const getJson = async <T>(url: string) => JSON.parse(await get(url)) as T;

/** Kör uppgifter med begränsad samtidighet så att källorna inte belastas i onödan. */
export async function pool<T, R>(items: T[], size: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(size, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
      }
    }),
  );
  return out;
}

/** Synlig text ur HTML. */
export function text(html: string): string {
  return html
    .replace(/<(script|style|svg)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;|&#160;|&#xA0;/gi, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'")
    .replace(/[\u00ad]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}
