import { createHmac, timingSafeEqual } from "node:crypto";

export const COOKIE = "avtal_session";
const DAYS = 60;

/** Utan lösenord är appen stängd, om man inte uttryckligen valt att köra den öppet på egen dator. */
export type Access = "open" | "password" | "closed";
/** En publicerad app får aldrig vara öppen, även om en lokal inställning råkar följa med. */
const published = () => !!process.env.CLOUDFLARE || "avtal" in globalThis;
export const access = (): Access => (process.env.APP_PASSWORD ? "password" : process.env.ALLOW_NO_PASSWORD === "1" && !published() ? "open" : "closed");

const sign = (text: string) => createHmac("sha256", `avtalsagenten:${process.env.APP_PASSWORD}`).update(text).digest("hex");
const same = (a: string, b: string) => timingSafeEqual(createHmac("sha256", "x").update(a).digest(), createHmac("sha256", "x").update(b).digest());

export const passwordOk = (given: string) => access() === "password" && same(given, process.env.APP_PASSWORD!);
export function newSession(now = Date.now()) {
  const until = String(now + DAYS * 86_400_000);
  return { value: `${until}.${sign(until)}`, maxAge: DAYS * 86_400 };
}
/** Byter man lösenord slutar alla gamla inloggningar att gälla. */
export function sessionOk(value: string | undefined, now = Date.now()): boolean {
  if (access() === "open") return true;
  if (access() === "closed" || !value) return false;
  const [until, mac = ""] = value.split(".");
  return Number(until) > now && same(mac, sign(until));
}
