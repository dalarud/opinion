"use client";
import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { Kupongvy, Rad } from "@/lib/kupong";
import type { Val } from "@/lib/rattning";
import { VILLTEXT, VILLVAL, type Vill } from "@/lib/vill";
import { Avgors, Radnummer } from "./Ark";
import { Kryss } from "./Penna";
import { spara, useLagrat } from "./useLagrat";

type Utkast = { svar: Record<string, Val>; vill: Record<string, Vill> };
const TOMT: Utkast = { svar: {}, vill: {} };
const FEL = "Det gick inte att lämna in. Dina kryss är sparade, försök igen.";
const LAST = "Kupongen låstes måndag 08.00, så den går inte att lämna in längre.";

function tolka(raw: string | null | undefined, rader: Rad[]): Utkast {
  try {
    const u = JSON.parse(raw ?? "") as Partial<Utkast>;
    const ut: Utkast = { svar: {}, vill: {} };
    for (const r of rader) {
      const s = u.svar?.[r.id];
      if (s && r.val.some((v) => v.val === s)) ut.svar[r.id] = s;
      const v = u.vill?.[r.id];
      if (v && r.villFraga && VILLVAL.includes(v)) ut.vill[r.id] = v;
    }
    return ut;
  } catch {
    return TOMT;
  }
}

export function OppenKupong({ kupong, forhandsvisning = false }: { kupong: Kupongvy; forhandsvisning?: boolean }) {
  const router = useRouter();
  const nyckel = `${forhandsvisning ? "forhand" : "kupong"}-${kupong.id}`;
  const raw = useLagrat(nyckel);
  const { svar, vill } = useMemo(() => tolka(raw, kupong.rader), [raw, kupong.rader]);
  const [senast, setSenast] = useState<string | null>(null);
  const [lage, setLage] = useState<"redo" | "skickar" | "klar">("redo");
  const [fel, setFel] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  const antal = Object.keys(svar).length;
  const klar = antal === kupong.rader.length;

  const kryssa = (rad: Rad, val: Val) => {
    setSenast(`${rad.id}:${val}`);
    spara(nyckel, JSON.stringify({ svar: { ...svar, [rad.id]: val }, vill }));
  };
  const onska = (rad: Rad, v: Vill | null) => {
    const ny = { ...vill };
    if (v) ny[rad.id] = v;
    else delete ny[rad.id];
    setSenast(v ? `${rad.id}:${v}` : null);
    spara(nyckel, JSON.stringify({ svar, vill: ny }));
  };

  async function lamnaIn() {
    setLage("skickar");
    setFel(null);
    try {
      const id = await fetch("/api/deltagare", { method: "POST" });
      if (!id.ok) throw new Error();
      const res = await fetch("/api/lamna-in", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ kupongId: kupong.id, svar, vill }),
      });
      if (res.ok || res.status === 409) {
        setLage("klar");
        dialog.current?.close();
        window.scrollTo(0, 0);
        // Även vill-svaren försvinner från enheten.
        spara(nyckel, null);
        router.refresh();
        return;
      }
      setFel(res.status === 403 ? LAST : FEL);
    } catch {
      setFel(FEL);
    }
    setLage("redo");
    dialog.current?.close();
  }

  if (lage === "klar") return <p className="p-6" role="status">Inlämnat. Facit kommer under veckan.</p>;

  return (
    <form onSubmit={(e) => { e.preventDefault(); if (klar && !forhandsvisning) dialog.current?.showModal(); }}>
      <ol>
        {kupong.rader.map((rad) => (
          <li key={rad.id} className="rad">
            <Radnummer rad={rad} />
            <div className="radinnehall">
              <div className="radtext">
                <h2 id={`fraga-${rad.id}`} className="fraga">{rad.fraga}</h2>
                {rad.forklaring && <p className="forklaring">{rad.forklaring}</p>}
              </div>
              <div className="val" role="radiogroup" aria-labelledby={`fraga-${rad.id}`}>
                {rad.val.map(({ val, text }) => (
                  <label key={val} className="alternativ" data-val={val}>
                    <input
                      type="radio" name={`tror-${rad.id}`} value={val}
                      checked={svar[rad.id] === val} onChange={() => kryssa(rad, val)}
                    />
                    <span className="ruta">
                      <span className="tecken">{val}</span>
                      {svar[rad.id] === val && <Kryss rad={rad.nummer} ritas={senast === `${rad.id}:${val}`} />}
                    </span>
                    <span className="alternativtext">{text}</span>
                  </label>
                ))}
              </div>
              <Avgors rad={rad} />
              {rad.villFraga && svar[rad.id] && (
                <div className="vill">
                  <div className="radtext">
                    <p className="vill-rubrik">Och vad vill du?</p>
                    <p id={`vill-${rad.id}`}>{rad.villFraga}</p>
                    <p className="fin">
                      {vill[rad.id]
                        ? <button type="button" className="textknapp" onClick={() => onska(rad, null)}>Ta bort svaret</button>
                        : "Frivilligt. Sparas aldrig ihop med dig."}
                    </p>
                  </div>
                  <div className="val" role="radiogroup" aria-labelledby={`vill-${rad.id}`}>
                    {VILLVAL.map((v) => (
                      <label key={v} className="alternativ">
                        <input
                          type="radio" name={`vill-${rad.id}`} value={v}
                          checked={vill[rad.id] === v} onChange={() => onska(rad, v)}
                        />
                        <span className="ruta">
                          {vill[rad.id] === v && <Kryss rad={rad.nummer + 1} ritas={senast === `${rad.id}:${v}`} />}
                        </span>
                        <span className="alternativtext">{VILLTEXT[v]}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </li>
        ))}
      </ol>

      <div className="inlamningslist frost" data-klar={klar || undefined}>
        <span className="framsteg" aria-hidden="true">
          {kupong.rader.map((r) => <span key={r.id} data-ifylld={svar[r.id] ? true : undefined} />)}
        </span>
        {fel && <p role="alert" className="w-full">{fel}</p>}
        <p aria-live="polite" className="siffror">{antal} av {kupong.rader.length} ifyllda</p>
        <button type="submit" className="knapp" disabled={!klar || forhandsvisning}>Lämna in</button>
      </div>

      <dialog ref={dialog} aria-labelledby="lamna-in-rubrik" className="kontrollfraga" onCancel={(e) => { if (lage === "skickar") e.preventDefault(); }}>
        <h2 id="lamna-in-rubrik">Lämna in? Du kan inte ändra dig sedan.</h2>
        <p className="dampad mt-2">Du behöver ha fyllt 13 år för att vara med.</p>
        <div className="mt-7 flex flex-wrap gap-3">
          <button type="button" className="knapp" onClick={lamnaIn} disabled={lage === "skickar"}>
            {lage === "skickar" ? "Lämnar in" : "Lämna in"}
          </button>
          <button type="button" className="knapp knapp-tom" onClick={() => dialog.current?.close()} disabled={lage === "skickar"}>Inte än</button>
        </div>
      </dialog>
    </form>
  );
}
