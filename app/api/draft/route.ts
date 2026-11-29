import { rateLimited, tooMany } from "@/lib/security";
import { budgetExceeded, overBudget } from "@/lib/budget";
import { NextResponse } from "next/server";
import { buildDraft } from "@/lib/caseflow";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: Request) {
  // per-IP limit so a leaked link cannot drain the Groq/Sarvam credits
  if (rateLimited(req, "ai", 60)) return tooMany();
  if (await overBudget("turn")) return budgetExceeded();
  try {
    const { caseId } = await req.json();
    const c = await buildDraft(caseId);
    return NextResponse.json({ case: c });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
