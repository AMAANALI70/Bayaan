import { NextResponse } from "next/server";
import { createCase } from "@/lib/caseflow";
import { langFromCode } from "@/lib/language";
import { warmPhrases } from "@/lib/turnStream";
import { rateLimited, tooMany } from "@/lib/security";

export const runtime = "nodejs";

export async function POST(req: Request) {
  if (rateLimited(req, "new-case", 10)) return tooMany();
  // only a first guess (the browser's language) for the greeting; the real language is detected from speech
  const { hint } = (await req.json().catch(() => ({}))) as { hint?: string };
  const c = await createCase(langFromCode(hint) ?? "en");
  warmPhrases(c.lang); // voice the fixed acknowledgements (all three languages) so turns can answer instantly
  return NextResponse.json({ id: c.id });
}

// No GET here on purpose: listing every complaint (names, phones, addresses) must never be public.
// The officer desk lists filed complaints through /api/portal/complaints, which needs the officer PIN.
