import Link from "next/link";
import { logout } from "@/app/actions";
import { ActionForm } from "@/components/form";
import { access } from "@/lib/auth";
import { requireLogin } from "@/lib/session";
export const metadata = { title: "Mer" };
const LINKS = [
  ["/hamta", "Hämta avtal", "Från Gmail eller en fil"], ["/cashback", "Cashback", "Vad som väntar och vad du kan ta ut"], ["/data", "Priser och källor", "Var priserna kommer ifrån"],
  ["/jamfor", "Jämför med egen besparing", "Lönar sig appen för dig?"], ["/installningar", "Inställningar", "Elförbrukning, läge, kort och dina uppgifter"], ["/om", "Så räknar vi", "Antaganden och integritet"],
];
export default async function More() {
  await requireLogin();
  return (
    <div className="space-y-6">
      <h1>Mer</h1>
      <ul className="card divide-y divide-line py-1">
        {LINKS.map(([href, t, d]) => <li key={href}><Link href={href} className="block py-3 hover:text-brand"><span className="font-semibold">{t}</span><span className="block text-soft">{d}</span></Link></li>)}
      </ul>
      {access() === "password" && <ActionForm action={logout} submit="Logga ut" pending="Loggar ut …" quiet />}
    </div>
  );
}
