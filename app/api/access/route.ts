import { NextResponse } from "next/server";

export async function POST(req: Request) {
  const { code } = (await req.json().catch(() => ({}))) as { code?: string };
  const expected = process.env.BAYAAN_ACCESS_CODE;
  if (!expected || code?.trim() !== expected) {
    return NextResponse.json({ ok: false, error: "That code is not right." }, { status: 401 });
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set("bayaan_access", expected, { httpOnly: true, sameSite: "lax", secure: true, path: "/", maxAge: 60 * 60 * 12 });
  return res;
}
