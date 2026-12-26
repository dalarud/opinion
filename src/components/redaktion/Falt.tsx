import type { ReactNode } from "react";
import { AMNEN } from "@/lib/arkiv";
import { PARTIER } from "@/lib/redaktion";

type Bas = { namn: string; etikett: string; hjalp?: string; varde?: string | null; smal?: boolean };

function Ram({ namn, etikett, hjalp, smal, children }: Bas & { children: ReactNode }) {
  return (
    <div className={smal ? "redfalt redfalt-smal" : "redfalt"}>
      <label htmlFor={namn}>{etikett}</label>
      {children}
      {hjalp && <p id={`${namn}-hjalp`} className="fin">{hjalp}</p>}
    </div>
  );
}
const besk = (p: Bas) => (p.hjalp ? `${p.namn}-hjalp` : undefined);

export function Text(p: Bas & { typ?: "text" | "date" | "url" | "number"; max?: number }) {
  return <Ram {...p}><input id={p.namn} name={p.namn} type={p.typ ?? "text"} maxLength={p.max} defaultValue={p.varde ?? ""} aria-describedby={besk(p)} autoComplete="off" /></Ram>;
}
export function Lang(p: Bas & { rader?: number; max?: number }) {
  return <Ram {...p}><textarea id={p.namn} name={p.namn} rows={p.rader ?? 3} maxLength={p.max} defaultValue={p.varde ?? ""} aria-describedby={besk(p)} /></Ram>;
}
export function Lista(p: Bas & { val: readonly (readonly [string, string])[]; tomt?: string }) {
  return (
    <Ram {...p}>
      <select id={p.namn} name={p.namn} defaultValue={p.varde ?? ""} aria-describedby={besk(p)}>
        {p.tomt !== undefined && <option value="">{p.tomt}</option>}
        {p.val.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select>
    </Ram>
  );
}
export function Kryssruta({ namn, children, ikryssad }: { namn: string; children: ReactNode; ikryssad?: boolean }) {
  return <label className="kryssruta"><input type="checkbox" name={namn} value="ja" defaultChecked={ikryssad} /><span>{children}</span></label>;
}
export const Id = ({ id }: { id: number }) => <input type="hidden" name="id" value={id} />;

export function Balansfalt({ amne, parti, sida }: { amne?: string; parti?: string | null; sida?: string | null }) {
  return (
    <div className="redrad">
      <Lista namn="amne" etikett="Ämne" varde={amne ?? "Politik"} val={AMNEN.map((a) => [a, a] as const)} smal />
      <Lista namn="parti" etikett="Handlar om parti" varde={parti} tomt="Inget" val={PARTIER.map((p) => [p, p] as const)} smal />
      <Lista namn="sida" etikett="Regering eller opposition" varde={sida} tomt="Ingen" val={[["regering", "Regeringen"], ["opposition", "Oppositionen"]]} smal />
    </div>
  );
}
