import { NextResponse, type NextRequest } from "next/server";
import { access, COOKIE, sessionOk } from "@/lib/auth";

export function proxy(req: NextRequest) {
  const path = req.nextUrl.pathname;
  if (path === "/api/import" || path === "/api/cron") return NextResponse.next(); // har egna nycklar
  if (access() === "closed") return new NextResponse("Sätt APP_PASSWORD innan appen används.", { status: 503, headers: { "content-type": "text/plain; charset=utf-8" } });
  if (path === "/logga-in" || sessionOk(req.cookies.get(COOKIE)?.value)) return NextResponse.next();
  if (path.startsWith("/api/")) return new NextResponse("Logga in", { status: 401 });
  return NextResponse.redirect(new URL("/logga-in", req.url));
}
export const config = { matcher: ["/((?!_next/static|icon-|sw.js|manifest.webmanifest|offline).*)"] };
