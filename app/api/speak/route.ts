import { NextResponse } from "next/server";
import { safeTts } from "@/lib/caseflow";
import type { Lang } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: Request) {
  const { text, lang } = (await req.json()) as { text: string; lang: Lang };
  if (!text?.trim()) return NextResponse.json({ audio: [] });
  const audio = await safeTts(text.slice(0, 3000), lang);
  return NextResponse.json({ audio });
}
