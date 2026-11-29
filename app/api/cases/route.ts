import { NextResponse } from "next/server";
import { createCase } from "@/lib/caseflow";
import { warmPhrases } from "@/lib/turnStream";
import { rateLimited, tooMany } from "@/lib/security";
import type { Lang } from "@/lib/types";

export const runtime = "nodejs";

export async function POST(req: Request) {
  if (rateLimited(req, "new-case", 10)) return tooMany();
  const { lang } = (await req.json().catch(() => ({}))) as { lang?: Lang };
  const l: Lang = lang === "en" || lang === "kn" ? lang : "hi";
  const c = await createCase(l);
  warmPhrases(l); // voice the fixed acknowledgements now, so turns can answer instantly
  return NextResponse.json({ id: c.id });
}

// No GET here on purpose: listing every complaint (names, phones, addresses) must never be public.
// The officer desk lists filed complaints through /api/portal/complaints, which needs the officer PIN.
