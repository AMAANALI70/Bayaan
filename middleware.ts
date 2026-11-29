import { NextResponse, type NextRequest } from "next/server";
import { accessToken, safeEqual } from "@/lib/security";

/**
 * Optional access gate (same lesson as DvaraVoice): when BAYAAN_ACCESS_CODE is set,
 * every page and API needs the code once (kept in a cookie as a hash of the code).
 * Used when the app is on a public URL, so a leaked link cannot burn the API quota.
 * Telegram's webhook stays open (it carries its own secret).
 */
const OPEN = [/^\/access/, /^\/api\/access/, /^\/api\/health$/, /^\/api\/telegram\/webhook/, /^\/_next\//, /^\/vendor\//, /^\/favicon/];

export async function middleware(req: NextRequest) {
  const code = process.env.BAYAAN_ACCESS_CODE;
  if (!code) return NextResponse.next();
  const { pathname, search } = req.nextUrl;
  if (OPEN.some((re) => re.test(pathname))) return NextResponse.next();
  const cookie = req.cookies.get("bayaan_access")?.value ?? "";
  if (cookie && safeEqual(cookie, await accessToken(code))) return NextResponse.next();
  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Access code required" }, { status: 401 });
  const url = req.nextUrl.clone();
  url.pathname = "/access";
  url.search = `?next=${encodeURIComponent(pathname + search)}`;
  return NextResponse.redirect(url);
}

export const config = { matcher: ["/((?!_next/static|_next/image).*)"] };
