import type { Metadata } from "next";
import { InteAn } from "@/components/InteAn";

export const metadata: Metadata = { title: "Om Folkfacit" };

export default function Sida() {
  return <InteAn rubrik="Om Folkfacit"><p>Varje vecka kommer 13 rader om verkliga händelser. Du kryssar det du tror och får facit under veckan. Alla får vara med, så svaren är inte ett mått på hela svenska folket. Resten av sidan är inte skriven än.</p></InteAn>;
}
