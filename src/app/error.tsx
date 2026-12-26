"use client";
import { InteAn } from "@/components/InteAn";

export default function Fel() {
  return (
    <InteAn rubrik="Något gick fel">
      <p className="mb-4">Dina kryss finns kvar på din enhet.</p>
      <button type="button" className="knapp" onClick={() => window.location.reload()}>Försök igen</button>
    </InteAn>
  );
}
