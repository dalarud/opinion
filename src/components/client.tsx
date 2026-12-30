"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

const LINKS = [["/", "Översikt"], ["/avtal", "Avtal"], ["/kalender", "Kalender"], ["/mer", "Mer"]];
const UNDER_MORE = ["/mer", "/cashback", "/data", "/jamfor", "/installningar", "/om", "/hamta"];
export function Nav() {
  const path = usePathname();
  if (path === "/start" || path === "/logga-in") return null;
  return (
    <nav aria-label="Huvudmeny" className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] sm:static sm:border-0 sm:pb-0">
      <ul className="mx-auto flex max-w-3xl sm:gap-1 sm:px-5">
        {LINKS.map(([href, t]) => {
          const on = href === "/mer" ? UNDER_MORE.includes(path) : href === "/" ? path === "/" || path.startsWith("/forslag") || path.startsWith("/guide") : path === href;
          return (
            <li key={href} className="flex-1 sm:flex-none">
              <Link href={href} aria-current={path === href ? "page" : on ? "true" : undefined}
                className={`flex min-h-14 items-center justify-center border-t-4 px-1 text-[0.95rem] font-semibold sm:min-h-11 sm:border-t-0 sm:border-b-4 sm:px-3 ${on ? "border-brand text-brand" : "border-transparent text-soft hover:text-ink"}`}>
                {t}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Laddar om medan priser hämtas i bakgrunden. */
export function AutoRefresh() {
  const router = useRouter();
  useEffect(() => { const t = setInterval(() => router.refresh(), 3000); return () => clearInterval(t); }, [router]);
  return null;
}
export function ServiceWorker() {
  useEffect(() => { if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") navigator.serviceWorker.register("/sw.js").catch(() => {}); }, []);
  return null;
}
export function Copy({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return <button type="button" className="btn-quiet" onClick={async () => { await navigator.clipboard.writeText(text); setDone(true); }}><span aria-live="polite">{done ? "Kopierat" : label}</span></button>;
}
/** Checklista som sparas i webbläsaren. */
export function Checklist({ id, items }: { id: string; items: { text: string; href?: string; link?: string }[] }) {
  const key = "checklista:" + id;
  const [done, setDone] = useState<number[]>([]);
  useEffect(() => { try { setDone(JSON.parse(localStorage.getItem(key) ?? "[]")); } catch {} }, [key]);
  const toggle = (i: number) => { const n = done.includes(i) ? done.filter((x) => x !== i) : [...done, i]; setDone(n); localStorage.setItem(key, JSON.stringify(n)); };
  return (
    <ol className="space-y-1">
      {items.map((x, i) => (
        <li key={i} className="flex gap-3 border-b border-line py-3 last:border-0">
          <input id={`c${i}`} type="checkbox" checked={done.includes(i)} onChange={() => toggle(i)} className="mt-0.5" />
          <div>
            <label htmlFor={`c${i}`} className={done.includes(i) ? "text-soft line-through" : ""}>{x.text}</label>
            {x.href && <p className="mt-1"><a href={x.href} target="_blank" rel="noopener noreferrer">{x.link} (öppnas i ny flik)</a></p>}
          </div>
        </li>
      ))}
    </ol>
  );
}
