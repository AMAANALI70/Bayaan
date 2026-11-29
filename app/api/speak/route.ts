import { rateLimited, tooMany } from "@/lib/security";
import { budgetExceeded, overBudget } from "@/lib/budget";
import { NextResponse } from "next/server";
import { safeTts } from "@/lib/caseflow";
import type { Lang } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: Request) {
  // per-IP limit so a leaked link cannot drain the Groq/Sarvam credits
  if (rateLimited(req, "ai", 60)) return tooMany();
  if (await overBudget("turn")) return budgetExceeded();
  const { text, lang } = (await req.json()) as { text: string; lang: Lang };
  if (!text?.trim()) return NextResponse.json({ audio: [] });
  const audio = await safeTts(text.slice(0, 3000), lang);
  return NextResponse.json({ audio });
}
