import { betygsform, RATT } from "@/components/Penna";
import { hamtaDb } from "@/db";
import { bild, FARG } from "@/lib/bild";
import { byggKupongvy, synligaKuponger, tolkaNyckel } from "@/lib/kupong";
import { nu, testlage } from "@/lib/miljo";
import { franMonster } from "@/lib/rattning";

/** Bilden till en delad kupong. Mönstret i länken säger rätt eller fel per rad, aldrig vad man kryssade. */
export async function GET(req: Request, { params }: { params: Promise<{ nyckel: string }> }) {
  const n = tolkaNyckel((await params).nyckel);
  const db = await hamtaDb();
  const rad = n && (await synligaKuponger(db, nu(), testlage())).find((k) => k.ar === n[0] && k.vecka === n[1]);
  const vy = rad && (await byggKupongvy(db, rad, null, nu()));
  if (!vy?.rattad) return new Response(null, { status: 404 });
  const monster = new URL(req.url).searchParams.get("r") ?? "";
  const poang = franMonster(monster, vy.rader.map((r) => vy.resultat[r.id]!.facit!));
  const visad = poang ?? vy.folketsPoang;
  const form = visad && betygsform(visad);
  return bild(
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ display: "flex", fontFamily: "Grotesk", fontSize: poang ? 92 : 78, lineHeight: 1, letterSpacing: "-0.045em" }}>{poang ? "Så gick det" : "Så gissade folket"}</div>
        <div style={{ display: "flex", marginTop: 18, fontSize: 32, color: FARG.dampad }}>
          {`Vecka ${vy.vecka}, ${vy.spann}${poang && vy.folketsPoang ? `. Folket fick ${vy.folketsPoang.ratt} av ${vy.folketsPoang.av}.` : ""}`}
        </div>
      </div>
      {form && (
        <svg viewBox={`0 0 ${form.b} 74`} width={(form.b * 150) / 74} height={150}>
          {form.linjer.map(({ s, x, y }, i) => <path key={i} d={s.form} transform={`translate(${x} ${y})`} fill={FARG.rod} />)}
          <path d={form.ring.form} fill={FARG.rod} />
        </svg>
      )}
    </div>,
    <div style={{ display: "flex", justifyContent: "space-between" }}>
      {poang ? [...monster].map((t, i) => (
        <div key={i} style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 66, height: 66, borderRadius: 10, background: t === "S" ? FARG.dimma : "#fff", border: `2px solid ${FARG.linje}` }}>
            {t === "R" && <svg viewBox="0 0 48 48" width="48" height="48">{RATT[(i + 1) % RATT.length]!.map((s, j) => <path key={j} d={s.form} fill={FARG.rod} />)}</svg>}
            {t === "S" && <div style={{ display: "flex", width: 26, height: 3, background: FARG.dampad }} />}
          </div>
          <div style={{ display: "flex", marginTop: 8, fontSize: 24, color: FARG.dampad }}>{String(i + 1)}</div>
        </div>
      )) : <div style={{ display: "flex", fontSize: 34 }}>Vad tror du händer nästa vecka?</div>}
    </div>,
    `Självvalda deltagare: ${vy.deltagare?.toLocaleString("sv-SE")}${vy.testdata ? ". Testdata" : ""}`,
  );
}
