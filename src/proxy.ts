import { NextResponse, type NextRequest } from "next/server";
/** Valfritt lösenord. Sätt APP_PASSWORD om appen nås från mer än din egen dator. */
export function proxy(req: NextRequest) {
  const password = process.env.APP_PASSWORD;
  if (!password) return NextResponse.next();
  const [scheme, value] = (req.headers.get("authorization") ?? "").split(" ");
  let given = "";
  try { if (scheme === "Basic") given = Buffer.from(value ?? "", "base64").toString().split(":").slice(1).join(":"); } catch {}
  if (given === password) return NextResponse.next();
  return new NextResponse("Lösenord krävs", { status: 401, headers: { "WWW-Authenticate": 'Basic realm="Avtalsagenten", charset="UTF-8"' } });
}
export const config = { matcher: ["/((?!_next/static|icon-|sw.js|manifest.webmanifest).*)"] };
