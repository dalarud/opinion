import "server-only";
import { cookies } from "next/headers";
import { arDeltagarId } from "./inlamning";

export const KAKA = "folkfacit_deltagare";

export async function deltagarId(): Promise<string | null> {
  const v = (await cookies()).get(KAKA)?.value;
  return arDeltagarId(v) ? v : null;
}

/** Stoppar anrop som andra webbplatser försöker göra i besökarens namn. */
export function franEgenSajt(req: Request): boolean {
  const plats = req.headers.get("sec-fetch-site");
  return plats === null || plats === "same-origin";
}
