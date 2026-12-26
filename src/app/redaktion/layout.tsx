import type { Metadata } from "next";
import type { ReactNode } from "react";

// Inloggningen kontrolleras på varje sida och i varje åtgärd, inte här: en layout körs inte om vid varje sidbyte.
export const metadata: Metadata = { title: { default: "Redaktionen", template: "%s · Redaktionen" }, robots: { index: false, follow: false } };

export default function Redaktionslayout({ children }: { children: ReactNode }) {
  return <div className="spalt redaktion">{children}</div>;
}
