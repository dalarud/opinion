"use client";
import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { Kupongvy, Rad } from "@/lib/kupong";
import type { Val } from "@/lib/rattning";
import { VILLTEXT, VILLVAL, type Vill } from "@/lib/vill";
import { Avgors } from "./Ark";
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

export function OppenKupong({ kupong }: { kupong: Kupongvy }) {
  const router = useRouter();
  const nyckel = `kupong-${kupong.id}`;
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

  if (lage === "klar") return <p className="px-5 py-10" role="status">Inlämnat. Facit kommer under veckan.</p>;

  return (
    <form onSubmit={(e) => { e.preventDefault(); if (klar) dialog.current?.showModal(); }}>
      <ol>
        {kupong.rader.map((rad) => {
          const kort = rad.val.every((v) => v.text.length <= 12);
          return (
            <li key={rad.id} className="rad">
              <div className="marginal"><span className="nummer">{rad.nummer}</span></div>
              <div className="min-w-0">
                <fieldset>
                  <legend className="fraga">{rad.fraga}</legend>
                  {rad.forklaring && <p className="dampad mb-2">{rad.forklaring}</p>}
                  <div className={kort ? "val-bredvid" : "val-under"}>
                    {rad.val.map(({ val, text }) => (
                      <label key={val} className="alternativ">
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
                </fieldset>
                {rad.villFraga && svar[rad.id] && (
                  <fieldset className="vill">
                    <legend className="vill-rubrik">Och vad vill du?</legend>
                    <p id={`vill-${rad.id}`}>{rad.villFraga}</p>
                    <div className="flex flex-wrap gap-x-5">
                      {VILLVAL.map((v) => (
                        <label key={v} className="villval">
                          <input
                            type="radio" name={`vill-${rad.id}`} value={v} aria-describedby={`vill-${rad.id}`}
                            checked={vill[rad.id] === v} onChange={() => onska(rad, v)}
                          />
                          <span className="ruta ruta-liten">
                            {vill[rad.id] === v && <Kryss rad={rad.nummer + 1} ritas={senast === `${rad.id}:${v}`} />}
                          </span>
                          {VILLTEXT[v]}
                        </label>
                      ))}
                    </div>
                    <p className="dampad text-sm">
                      Går att hoppa över. Sparas bara som en siffra i en summa, aldrig ihop med dig.
                      {vill[rad.id] && <> <button type="button" className="textknapp" onClick={() => onska(rad, null)}>Ta bort svaret</button></>}
                    </p>
                  </fieldset>
                )}
                <Avgors rad={rad} />
              </div>
            </li>
          );
        })}
      </ol>

      <div className="inlamningslist">
        {fel && <p role="alert" className="w-full font-bold">{fel}</p>}
        <p aria-live="polite"><strong className="siffra">{antal} av {kupong.rader.length}</strong> ifyllda</p>
        <button type="submit" className="knapp" disabled={!klar}>Lämna in</button>
      </div>

      <dialog ref={dialog} aria-labelledby="lamna-in-rubrik" className="kontrollfraga" onCancel={(e) => { if (lage === "skickar") e.preventDefault(); }}>
        <h2 id="lamna-in-rubrik">Lämna in? Du kan inte ändra dig sedan.</h2>
        <p className="dampad">Du behöver ha fyllt 13 år för att vara med.</p>
        <div className="mt-5 flex flex-wrap gap-3">
          <button type="button" className="knapp" onClick={lamnaIn} disabled={lage === "skickar"}>
            {lage === "skickar" ? "Lämnar in" : "Lämna in"}
          </button>
          <button type="button" className="knapp knapp-tom" onClick={() => dialog.current?.close()} disabled={lage === "skickar"}>Inte än</button>
        </div>
      </dialog>
    </form>
  );
}
