import { hamtaDb } from "@/db";
import { blevText, gemen, hamtaFraga } from "@/lib/arkiv";
import { bild, FARG } from "@/lib/bild";
import { nu, testlage } from "@/lib/miljo";
import { procent } from "@/lib/rattning";
import { VILLVAL } from "@/lib/vill";

/** Bilden till en fråga. Folkets svar finns bara med när kupongen är låst. */
export async function GET(_: Request, { params }: { params: Promise<{ slug: string }> }) {
  const f = await hamtaFraga(await hamtaDb(), (await params).slug, null, nu(), testlage());
  if (!f) return new Response(null, { status: 404 });
  const { kupong, rad, res } = f;
  const blev = blevText(rad, res);
  const storst = res.folket?.val;
  const meningar: { text: string; andel?: number; rod?: boolean }[] = [];
  if (res.vill?.visas) {
    meningar.push({ text: `${procent(VILLVAL.map((k) => (res.vill?.visas ? res.vill.fordelning[k] : 0)))[0]} % ville det.` });
    meningar.push({ text: `${res.vill.trorBlirAv} % trodde det.` });
  } else if (storst) {
    meningar.push({ text: `${res.folket!.andel[storst]} % trodde: ${gemen(rad.val.find((v) => v.val === storst)!.text)}.` });
  }
  if (blev) meningar.push({ text: `Det blev: ${gemen(blev)}.`, rod: true });
  if (res.facit?.struken) meningar.push({ text: "Raden ströks.", rod: true });
  if (meningar.length === 0) meningar.push({ text: "Vad tror du?" });
  const storlek = Math.max(...meningar.map((m) => m.text.length)) > 26 ? 66 : 88;
  const antal = kupong.deltagare === null ? "" : `Självvalda deltagare: ${kupong.deltagare.toLocaleString("sv-SE")}${kupong.testdata ? ". Testdata" : ""}`;
  return bild(
    <div style={{ display: "flex", fontSize: 38, lineHeight: 1.25, maxWidth: 980 }}>{rad.villFraga && res.vill?.visas ? rad.villFraga : rad.fraga}</div>,
    <div style={{ display: "flex", flexDirection: "column", fontFamily: "Grotesk", fontSize: storlek, lineHeight: 1.08, letterSpacing: "-0.045em" }}>
      {meningar.map((m) => <div key={m.text} style={{ display: "flex", color: m.rod ? FARG.rod : FARG.text }}>{m.text}</div>)}
    </div>,
    antal,
  );
}
