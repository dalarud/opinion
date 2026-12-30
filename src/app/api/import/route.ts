import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { importMails, mailKey } from "@/import/apply";
import { readMail } from "@/import/read";
import { db } from "@/lib/db";
import { pendingMail } from "@/lib/notify";

export const maxDuration = 60;
const day = z.iso.datetime({ offset: true });
const body = z.union([
  z.object({ check: z.array(z.string().max(100)).max(500) }),
  z.object({ messages: z.array(z.object({
    id: z.string().min(1).max(100), from: z.string().max(500), subject: z.string().max(1000), date: day, text: z.string().max(100_000), html: z.string().max(300_000).optional(),
    files: z.array(z.object({ name: z.string().max(300), data: z.base64() })).max(10),
  })).max(20) }),
  z.object({ news: z.literal(true) }),
  z.object({ sent: z.literal(true) }),
]);

/** Tar emot mejl från skriptet i ditt Google-konto. Nyckeln ger bara rätt att lämna in, inte att läsa avtal. */
export async function POST(req: Request) {
  const h = await db.household.findFirst();
  const key = req.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  const given = createHash("sha256").update(key).digest(), want = Buffer.from(h?.importHash ?? "", "hex");
  if (want.length !== given.length || !timingSafeEqual(given, want)) return Response.json({ error: "Fel nyckel. Skapa ett nytt skript i appen." }, { status: 401 });
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Fel format" }, { status: 400 });
  const b = parsed.data;
  if ("check" in b) {
    const have = new Set((await db.importedMail.findMany({ where: { id: { in: b.check.map(mailKey) } }, select: { id: true } })).map((x) => x.id));
    return Response.json({ need: b.check.filter((id) => !have.has(mailKey(id))) });
  }
  if ("messages" in b) {
    const mails = [];
    for (const m of b.messages) mails.push(await readMail({ ...m, files: m.files.map((f) => ({ name: f.name, data: Buffer.from(f.data, "base64") })) }));
    return Response.json({ found: (await importMails(mails)).length });
  }
  const p = await pendingMail();
  if ("sent" in b) { await p?.done(); return Response.json({ ok: true }); }
  return Response.json({ mail: p?.mail ?? null });
}
