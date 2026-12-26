import { pennstreck } from "@/lib/penna";

/** Stora oskarpa penndrag bakom det frostade glaset. Bara stämning, ingen information. */
const DRAG = [
  pennstreck("M-6 4 C16 26 38 50 66 92", 15),
  pennstreck("M60 -4 C44 24 22 58 -4 88", 15),
  pennstreck("M136 8 C112 -4 84 16 84 46 C84 76 108 92 132 86 C158 80 168 54 160 32 C154 14 138 4 118 10", 13),
];

export function Bakgrund() {
  return (
    <div className="bakgrund" aria-hidden="true">
      <svg viewBox="0 0 160 90" preserveAspectRatio="xMidYMid slice">{DRAG.map((d) => <path key={d} d={d} />)}</svg>
    </div>
  );
}
