"use client";
import { startTransition, useActionState, useEffect, useRef, type ReactNode } from "react";
import type { Svar } from "@/app/redaktion/actions";

type Props = {
  atgard: (fore: Svar, f: FormData) => Promise<Svar>;
  knapp: string;
  /** Fråga som måste bekräftas innan formuläret skickas. */
  bekrafta?: string;
  tyst?: boolean;
  children?: ReactNode;
};

/** Skickar utan att tömma fälten, så att inget man skrivit försvinner om något är fel. */
export function Formular({ atgard, knapp, bekrafta, tyst = false, children }: Props) {
  const [svar, skicka, vantar] = useActionState(atgard, {});
  const andrat = useRef(false);

  useEffect(() => { if (svar.ok) andrat.current = false; }, [svar]);
  useEffect(() => {
    const varna = (e: BeforeUnloadEvent) => { if (andrat.current) e.preventDefault(); };
    window.addEventListener("beforeunload", varna);
    return () => window.removeEventListener("beforeunload", varna);
  }, []);

  return (
    <form
      className="redform"
      onChange={() => { andrat.current = true; }}
      onSubmit={(e) => {
        e.preventDefault();
        if (vantar || (bekrafta && !window.confirm(bekrafta))) return;
        const data = new FormData(e.currentTarget);
        startTransition(() => skicka(data));
      }}
    >
      {children}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <button type="submit" className={tyst ? "textknapp" : "knapp"} aria-disabled={vantar}>{vantar ? "Sparar" : knapp}</button>
        <span role="status">{!vantar && svar.ok}</span>
      </div>
      {!vantar && svar.fel && <p role="alert" className="redfel">{svar.fel}</p>}
    </form>
  );
}
