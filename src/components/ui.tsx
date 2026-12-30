import type { ReactNode } from "react";
import type { Source } from "@/engine/types";
import { age } from "@/lib/format";

export function SourceNote({ source }: { source: Source }) {
  const kind = { erbjudande: "Källa", uppgift: "Din uppgift", spotpris: "Spotpris", antagande: "Antagande" }[source.kind];
  const web = source.url?.startsWith("http");
  return (
    <span className="text-base text-soft">
      {source.text !== kind && <><strong className={source.kind === "antagande" ? "text-warn" : ""}>{kind}:</strong>{" "}</>}
      {web ? <a href={source.url} target="_blank" rel="noopener noreferrer">{source.text}</a> : source.text}
      {source.date && <> ({source.kind === "uppgift" ? "angiven" : "hämtad"} {age(source.date)})</>}
    </span>
  );
}
export const Notice = ({ children, tone = "warn" }: { children: ReactNode; tone?: "warn" | "ok" | "bad" }) => (
  <div className={`rounded-lg px-4 py-3 ${tone === "warn" ? "bg-warn-bg text-warn" : tone === "bad" ? "bg-bad-bg text-bad" : "bg-mint text-brand-dark"}`}>{children}</div>
);
