import { redirect } from "next/navigation";
import { Onboarding } from "@/components/onboarding";
import { db } from "@/lib/db";
export const metadata = { title: "Kom igång" };
export default async function Start() {
  if (await db.household.findFirst()) redirect("/");
  return <Onboarding />;
}
