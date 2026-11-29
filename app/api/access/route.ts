import { NextResponse } from "next/server";
import { accessToken, rateLimited, safeEqual, tooMany } from "@/lib/security";

export const runtime = "nodejs";

export async function POST(req: Request) {
  // 5 tries a minute per IP: stops anyone guessing the code by brute force
  if (rateLimited(req, "access", 5)) return tooMany();
  const { code } = (await req.json().catch(() => ({}))) as { code?: string };
  const expected = process.env.BAYAAN_ACCESS_CODE;
  if (!expected || !safeEqual(code?.trim() ?? "", expected)) {
    return NextResponse.json({ ok: false, error: "That code is not right." }, { status: 401 });
  }
  const res = NextResponse.json({ ok: true });
  // the cookie holds a hash of the code, not the code itself
  res.cookies.set("bayaan_access", await accessToken(expected), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 12 });
  return res;
}
