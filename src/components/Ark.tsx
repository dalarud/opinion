import type { ReactNode } from "react";
import type { Rad } from "@/lib/kupong";

export function Testmarke({ children = "Testdata" }: { children?: ReactNode }) {
  return <span className="testmarke">{children}</span>;
}

/** Säger alltid hur många som svarat och att det inte gäller hela folket. */
export function Antalstext({ antal, testdata = false }: { antal: number; testdata?: boolean }) {
  return (
    <p className="fin">
      Så svarade {antal.toLocaleString("sv-SE")} deltagare. Alla får vara med, så det är inte ett mått på hela svenska folket.{testdata && <> <Testmarke /></>}
    </p>
  );
}

/** Källa och datum syns alltid. Regeln fälls ut. */
export function Avgors({ rad }: { rad: Rad }) {
  return (
    <div className="avgors">
      <p>Facit från {rad.kallaUrl ? <a href={rad.kallaUrl} rel="noopener">{rad.kalla}</a> : rad.kalla}, senast {rad.avgors}</p>
      <details>
        <summary>Så avgörs den</summary>
        <p>{rad.facitregel}</p>
      </details>
    </div>
  );
}

export function Radnummer({ rad, children }: { rad: Rad; children?: ReactNode }) {
  return (
    <div className="nummer">
      <span>{rad.nummer}</span>
      <span className="amne">{rad.amne}</span>
      {children}
    </div>
  );
}
