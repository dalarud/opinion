import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { COOKIE, sessionOk } from "./auth";
import { computePlan, loadHousehold } from "./plan";

/** Kontrolleras även här, inte bara i proxy.ts, så att ett fel i ett led inte räcker för att komma åt något. */
export async function requireLogin(): Promise<void> {
  if (!sessionOk((await cookies()).get(COOKIE)?.value)) redirect("/logga-in");
}

export async function pageHousehold() {
  await requireLogin();
  return (await loadHousehold()) ?? redirect("/start");
}
export async function pagePlan() {
  await requireLogin();
  return (await computePlan()) ?? redirect("/start");
}
