import type { CSSProperties, ReactNode } from "react";

type Props = { rubrik: string; niva?: "h1" | "h2"; fakta: ReactNode; betyg?: ReactNode; ordning?: number; children?: ReactNode };

/** Rubrik och en rad fakta: vilken vecka, när den låses eller hur folket gjorde. */
export function Sidhuvud({ rubrik, niva: Rubrik = "h1", fakta, betyg, ordning, children }: Props) {
  return (
    <header className="huvud" style={ordning === undefined ? undefined : ({ "--i": ordning } as CSSProperties)}>
      <div className="rubrikrad">
        <Rubrik className="rubrik">{rubrik}</Rubrik>
        {betyg}
      </div>
      <p className="fakta">{fakta}</p>
      {children && <div className="ingress">{children}</div>}
    </header>
  );
}
