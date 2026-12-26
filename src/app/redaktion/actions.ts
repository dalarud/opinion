"use server";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { hamtaDb } from "@/db";
import { arAmne } from "@/lib/arkiv";
import { rattLosenord, SESSION_TIMMAR, skapaSession } from "@/lib/inloggning";
import { STATUSTEXT, type Loftesstatus } from "@/lib/loften";
import { nu, testlage } from "@/lib/miljo";
import { VALORDNING, type Val } from "@/lib/rattning";
import {
  avgorLofte, laggTillUppfoljning, PARTIER, publiceraKupong, publiceraLofte, Redaktionsfel, sattFacit, skapaKupong,
  sparaFraga, sparaLofte, taBortKupong, taBortLofte, taBortUppfoljning, type Sida,
} from "@/lib/redaktion";
import { kravRedaktor, REDAKTIONSKAKA, redaktionslosen } from "@/lib/redaktor";

export type Svar = { ok?: string; fel?: string };

const text = (f: FormData, namn: string, max = 1000): string => {
  const v = f.get(namn);
  const t = typeof v === "string" ? v.replace(/\r\n/g, "\n").trim() : "";
  if (t.length > max) throw new Redaktionsfel(`En text är för lång. Högst ${max} tecken.`);
  return t;
};
const kanske = (f: FormData, namn: string, max?: number) => text(f, namn, max) || null;
const tal = (f: FormData, namn: string): number => {
  const t = text(f, namn);
  if (!/^[1-9]\d{0,8}$/.test(t)) throw new Redaktionsfel("Något i formuläret är fel. Ladda om sidan.");
  return Number(t);
};
const dag = (f: FormData, namn: string): string => {
  const t = text(f, namn);
  const d = new Date(`${t}T00:00:00Z`);
  if (!/^20\d\d-\d\d-\d\d$/.test(t) || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== t) throw new Redaktionsfel("Fyll i ett riktigt datum.");
  return t;
};
/** Bara vanliga webblänkar, så att en länk aldrig kan köra kod. */
const lank = (f: FormData, namn: string): string | null => {
  const t = kanske(f, namn, 2000);
  if (t && !(/^https?:\/\//i.test(t) && URL.canParse(t))) throw new Redaktionsfel("Länken ska börja med https://");
  return t;
};
const val = (f: FormData, namn: string): Val | null => VALORDNING.find((v) => v === f.get(namn)) ?? null;
const parti = (f: FormData) => PARTIER.find((p) => p === f.get("parti")) ?? null;
const sida = (f: FormData): Sida | null => (["regering", "opposition"] as const).find((s) => s === f.get("sida")) ?? null;
const amne = (f: FormData) => {
  const a = f.get("amne");
  if (!arAmne(a)) throw new Redaktionsfel("Välj ett ämne.");
  return a;
};

/** Kontrollerar inloggningen, kör och gör om kända fel till text. */
async function kor(gor: () => Promise<string>): Promise<Svar> {
  await kravRedaktor();
  try {
    const ok = await gor();
    revalidatePath("/", "layout");
    return { ok };
  } catch (e) {
    return { fel: e instanceof Redaktionsfel ? e.message : "Det gick inte att spara. Försök igen." };
  }
}

export async function loggaIn(_: Svar, f: FormData): Promise<Svar> {
  const losen = redaktionslosen();
  const forsok = f.get("losenord");
  if (!losen || typeof forsok !== "string" || forsok.length > 200 || !rattLosenord(losen, forsok)) {
    // Gör det långsamt att gissa. Lösenordet är dessutom minst 16 tecken.
    await new Promise((r) => setTimeout(r, 1000));
    return { fel: "Fel lösenord." };
  }
  (await cookies()).set(REDAKTIONSKAKA, skapaSession(losen, Date.now()), {
    httpOnly: true, sameSite: "strict", secure: Boolean(process.env.DATABASE_URL), path: "/redaktion", maxAge: SESSION_TIMMAR * 3600,
  });
  redirect("/redaktion");
}

export async function loggaUt(): Promise<void> {
  (await cookies()).delete({ name: REDAKTIONSKAKA, path: "/redaktion" });
  redirect("/redaktion/logga-in");
}

export async function nyKupong(_: Svar, f: FormData): Promise<Svar> {
  let id = 0;
  const svar = await kor(async () => { id = await skapaKupong(await hamtaDb(), tal(f, "ar"), tal(f, "vecka"), nu()); return "Skapad."; });
  if (svar.ok) redirect(`/redaktion/kupong/${id}`);
  return svar;
}

export async function publicera(_: Svar, f: FormData): Promise<Svar> {
  return kor(async () => {
    if (f.get("kontrollerat") !== "ja") throw new Redaktionsfel("Kryssa i att du har kontrollerat kupongen.");
    await publiceraKupong(await hamtaDb(), tal(f, "id"), nu());
    return "Publicerad.";
  });
}

export async function kastaKupong(_: Svar, f: FormData): Promise<Svar> {
  const svar = await kor(async () => { await taBortKupong(await hamtaDb(), tal(f, "id"), nu()); return "Borttagen."; });
  if (svar.ok) redirect("/redaktion");
  return svar;
}

export async function sparaRad(_: Svar, f: FormData): Promise<Svar> {
  return kor(async () => {
    await sparaFraga(await hamtaDb(), tal(f, "id"), {
      fraga: text(f, "fraga", 200), forklaring: kanske(f, "forklaring", 400), amne: amne(f),
      val: Object.fromEntries(VALORDNING.map((v) => [v, text(f, `val-${v}`, 60)])),
      facitregel: text(f, "facitregel"), kalla: text(f, "kalla", 120), kallaUrl: lank(f, "kallaUrl"), avgors: dag(f, "avgors"),
      villFraga: kanske(f, "villFraga", 200), villBlirAv: val(f, "villBlirAv"), parti: parti(f), sida: sida(f),
    });
    return "Sparat.";
  });
}

export async function sparaFacit(_: Svar, f: FormData): Promise<Svar> {
  return kor(async () => {
    const ratt = val(f, "ratt");
    if (!ratt && f.get("ratt") !== "struken") throw new Redaktionsfel("Välj vad det blev, eller stryk raden.");
    const blev = await sattFacit(await hamtaDb(), tal(f, "id"), { ratt, vadHande: kanske(f, "vadHande", 1200), kallaUrl: lank(f, "kallaUrl"), skal: kanske(f, "skal", 400) }, nu(), testlage());
    return { nytt: "Facit är satt och syns på sajten.", rattat: "Facit är ändrat. Rättelsen syns på frågans sida.", text: "Sparat." }[blev];
  });
}

export async function nyUppfoljning(_: Svar, f: FormData): Promise<Svar> {
  return kor(async () => {
    await laggTillUppfoljning(await hamtaDb(), tal(f, "id"), { datum: dag(f, "datum"), text: text(f, "text"), kallaUrl: lank(f, "kallaUrl") }, nu());
    return "Tillagd.";
  });
}

export async function kastaUppfoljning(_: Svar, f: FormData): Promise<Svar> {
  return kor(async () => { await taBortUppfoljning(await hamtaDb(), tal(f, "id"), nu()); return "Borttagen."; });
}

export async function sparaLoftet(_: Svar, f: FormData): Promise<Svar> {
  const nytt = !f.get("id");
  let id = 0;
  const svar = await kor(async () => {
    id = await sparaLofte(await hamtaDb(), nytt ? null : tal(f, "id"), {
      person: text(f, "person", 100), roll: text(f, "roll", 100), parti: parti(f), sida: sida(f), amne: amne(f),
      lofte: text(f, "lofte", 400), arCitat: f.get("arCitat") === "ja", datum: dag(f, "datum"), kalla: text(f, "kalla", 120), kallaUrl: lank(f, "kallaUrl"),
      kriterium: text(f, "kriterium", 400), senast: dag(f, "senast"), fragaId: f.get("fragaId") ? tal(f, "fragaId") : null, anteckning: kanske(f, "anteckning"),
    });
    return "Sparat.";
  });
  if (svar.ok && nytt) redirect(`/redaktion/loften/${id}`);
  return svar;
}

export async function publiceraLoftet(_: Svar, f: FormData): Promise<Svar> {
  return kor(async () => {
    if (f.get("kontrollerat") !== "ja") throw new Redaktionsfel("Kryssa i att du har kontrollerat löftet.");
    await publiceraLofte(await hamtaDb(), tal(f, "id"), nu());
    return "Publicerat.";
  });
}

export async function kastaLofte(_: Svar, f: FormData): Promise<Svar> {
  const svar = await kor(async () => { await taBortLofte(await hamtaDb(), tal(f, "id"), nu()); return "Borttaget."; });
  if (svar.ok) redirect("/redaktion/loften");
  return svar;
}

export async function avgorLoftet(_: Svar, f: FormData): Promise<Svar> {
  return kor(async () => {
    const status = String(f.get("status"));
    if (!Object.hasOwn(STATUSTEXT, status)) throw new Redaktionsfel("Välj hur det gick.");
    await avgorLofte(await hamtaDb(), tal(f, "id"), {
      status: status as Loftesstatus, motivering: kanske(f, "motivering", 600), avgjortKallaUrl: lank(f, "avgjortKallaUrl"), svar: kanske(f, "svar", 1200), skal: kanske(f, "skal", 400),
    }, nu());
    return "Sparat.";
  });
}
