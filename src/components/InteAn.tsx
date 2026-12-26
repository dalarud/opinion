import type { ReactNode } from "react";

export function InteAn({ rubrik, children }: { rubrik: string; children: ReactNode }) {
  return (
    <section className="ark mx-auto max-w-[680px]">
      <header className="arkhuvud"><h1 className="arkrubrik">{rubrik}</h1></header>
      <div className="p-6">{children}</div>
    </section>
  );
}
