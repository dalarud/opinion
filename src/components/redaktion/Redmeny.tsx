import Link from "next/link";
import { loggaUt } from "@/app/redaktion/actions";

const SIDOR = [["/redaktion", "Kuponger"], ["/redaktion/loften", "Löften"], ["/redaktion/balans", "Balans"], ["/redaktion/logg", "Logg"]] as const;

export function Redmeny({ har }: { har?: (typeof SIDOR)[number][0] }) {
  return (
    <nav className="amnesval redmeny" aria-label="Redaktionen">
      {SIDOR.map(([href, namn]) => <Link key={href} href={href} aria-current={har === href ? "page" : undefined}>{namn}</Link>)}
      <form action={loggaUt}><button type="submit">Logga ut</button></form>
    </nav>
  );
}
