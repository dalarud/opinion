import type { CSSProperties, ReactNode } from "react";

type Falt = { etikett: string; varde: ReactNode; doljs?: boolean };
type Props = { rubrik: string; niva?: "h1" | "h2"; falt: Falt[]; betyg?: ReactNode; ordning?: number; children?: ReactNode };

/** Rubrik och en rad med fakta: vilken vecka, när den låses och när facit kommer. */
export function Sidhuvud({ rubrik, niva: Rubrik = "h1", falt, betyg, ordning, children }: Props) {
  return (
    <header style={ordning === undefined ? undefined : ({ "--i": ordning } as CSSProperties)}>
      <div className="rubrikrad">
        <Rubrik className="rubrik">{rubrik}</Rubrik>
        {betyg}
      </div>
      <dl className="falt">
        {falt.map((f) => (
          <div key={f.etikett}>
            <dt>{f.etikett}</dt>
            <dd className={f.doljs ? "facit-vantar" : undefined}>{f.varde}</dd>
          </div>
        ))}
      </dl>
      {children && <div className="ingress">{children}</div>}
    </header>
  );
}
