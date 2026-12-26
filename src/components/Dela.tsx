"use client";
import { useState } from "react";

export function Dela({ text, vag = "/", etikett }: { text: string; vag?: string; etikett: string }) {
  const [svar, setSvar] = useState("");
  async function dela() {
    const url = window.location.origin + vag;
    try {
      if (navigator.share) await navigator.share({ text, url });
      else {
        await navigator.clipboard.writeText(`${text} ${url}`);
        setSvar("Länken är kopierad.");
      }
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) setSvar(`Kopiera länken själv: ${url}`);
    }
  }
  return (
    <>
      <button type="button" className="knapp" onClick={dela}>{etikett}</button>
      <span role="status" className="order-last w-full empty:hidden">{svar}</span>
    </>
  );
}
