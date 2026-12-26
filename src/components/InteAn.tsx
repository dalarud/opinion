import type { ReactNode } from "react";

export function InteAn({ rubrik, children }: { rubrik: string; children: ReactNode }) {
  return (
    <div className="spalt">
      <h1 className="rubrik rubrik-ensam">{rubrik}</h1>
      <div className="ingress max-w-[34rem] text-lg">{children}</div>
    </div>
  );
}
