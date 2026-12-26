import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import type { ReactNode } from "react";
import { DRAG } from "@/components/Penna";

/** Delningsbilder, 1200 × 630. Samma färger som ljusa läget i globals.css. */
export const FARG = { dimma: "#dfe7e2", ark: "#f8fbf9", text: "#161a1d", dampad: "#47524c", linje: "#c3cfc8", gul: "#ffe94d", rod: "#b81825" };

const typsnitt = Promise.all(["familjen-grotesk-700", "atkinson-hyperlegible-next-500"].map((n) => readFile(join(process.cwd(), "src/assets", `${n}.woff`))));

export function Marke() {
  return (
    <div style={{ display: "flex", position: "relative", fontFamily: "Grotesk", fontSize: 44, letterSpacing: "-0.035em" }}>
      <div style={{ display: "flex", background: FARG.gul, padding: "0 2px 0 8px" }}>Folk</div>
      <div style={{ display: "flex" }}>facit</div>
      <svg viewBox="0 0 90 9" width="92" height="10" style={{ position: "absolute", right: 0, bottom: -8 }}><path d={DRAG.form} fill={FARG.rod} /></svg>
    </div>
  );
}

export async function bild(topp: ReactNode, mitten: ReactNode, fot: string) {
  const [grotesk, atkinson] = await typsnitt;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", padding: 36, background: FARG.dimma, color: FARG.text, fontFamily: "Atkinson" }}>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", flex: 1, padding: "40px 52px 36px", background: FARG.ark, borderRadius: 20 }}>
          <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", flex: 1, paddingBottom: 44 }}>{topp}{mitten}</div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <Marke />
            <div style={{ display: "flex", fontSize: 26, color: FARG.dampad }}>{fot}</div>
          </div>
        </div>
      </div>
    ),
    {
      width: 1200, height: 630,
      headers: { "cache-control": "public, max-age=3600" },
      fonts: [{ name: "Grotesk", data: new Uint8Array(grotesk!).buffer, weight: 700, style: "normal" }, { name: "Atkinson", data: new Uint8Array(atkinson!).buffer, weight: 500, style: "normal" }],
    },
  );
}
