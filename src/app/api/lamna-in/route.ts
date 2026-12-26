import { hamtaDb } from "@/db";
import { lamnaIn, tolkaInlamning, type Inlamningssvar } from "@/lib/inlamning";
import { nu, testlage } from "@/lib/miljo";
import { deltagarId, franEgenSajt } from "@/lib/session";

const STATUS: Record<Inlamningssvar, number> = { ok: 200, redan: 409, stangd: 403, ogiltig: 400 };
const MAX_TECKEN = 5_000;

export async function POST(req: Request) {
  const svara = (svar: Inlamningssvar) => Response.json({ svar }, { status: STATUS[svar] });
  if (!franEgenSajt(req)) return svara("ogiltig");
  const id = await deltagarId();
  let inl = null;
  try {
    const text = await req.text();
    if (text.length <= MAX_TECKEN) inl = tolkaInlamning(JSON.parse(text));
  } catch {
    // Trasig indata behandlas som ogiltig.
  }
  if (!id || !inl) return svara("ogiltig");
  try {
    return svara(await lamnaIn(await hamtaDb(), id, inl, nu(), testlage()));
  } catch {
    // Felet från databasen innehåller svaren. Därför loggas bara att det hände.
    console.error("En inlämning misslyckades.");
    return Response.json({ svar: "fel" }, { status: 500 });
  }
}
