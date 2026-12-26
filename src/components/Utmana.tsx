"use client";
import { useState } from "react";

export function Utmana({ vecka }: { vecka: number }) {
  const [svar, setSvar] = useState("");
  async function dela() {
    const text = `Jag har lämnat in Folkfacit v. ${vecka}. Vad tror du?`;
    const url = window.location.origin;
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
      <button type="button" className="knapp" onClick={dela}>Utmana någon</button>
      <span role="status" className="order-last w-full empty:hidden">{svar}</span>
    </>
  );
}
