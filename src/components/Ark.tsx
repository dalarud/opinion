import type { ReactNode } from "react";
import type { Rad } from "@/lib/kupong";

export function Testmarke({ children = "Testdata" }: { children?: ReactNode }) {
  return <span className="testmarke">{children}</span>;
}

/** Säger alltid hur många som svarat och att det inte gäller hela folket. */
export function Antalstext({ antal, testdata }: { antal: number; testdata: boolean }) {
  return (
    <p className="dampad text-sm">
      Så svarade {antal.toLocaleString("sv-SE")} deltagare. Alla får vara med, så det är inte ett mått på hela svenska folket.
      {testdata && <> <Testmarke /></>}
    </p>
  );
}

export function Avgors({ rad }: { rad: Rad }) {
  return (
    <details className="avgors">
      <summary>Så avgörs den</summary>
      <div>
        <p>{rad.facitregel}</p>
        <p>
          Källa: {rad.kallaUrl ? <a href={rad.kallaUrl} rel="noopener">{rad.kalla}</a> : rad.kalla}. Avgörs senast {rad.avgors}.
        </p>
      </div>
    </details>
  );
}
