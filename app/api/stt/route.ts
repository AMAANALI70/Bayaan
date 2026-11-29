import { NextResponse } from "next/server";
import { overBudget, budgetExceeded } from "@/lib/budget";
import { rateLimited, tooMany } from "@/lib/security";
import { speechToText } from "@/lib/sarvam";
import { langFromCode } from "@/lib/language";

export const runtime = "nodejs";
export const maxDuration = 30;

/** Transcribe one piece of speech while the person is still talking. The language is detected, not chosen. */
export async function POST(req: Request) {
  // per-IP limit + a daily budget for everyone, so a public link cannot drain the Sarvam/Groq credits
  if (rateLimited(req, "stt", 120)) return tooMany();
  if (await overBudget("stt")) return budgetExceeded();
  const t0 = Date.now();
  try {
    const form = await req.formData();
    const hint = langFromCode(String(form.get("hint") ?? "")) ?? undefined;
    const audio = form.get("audio");
    if (!(audio instanceof Blob)) return NextResponse.json({ text: "", lang: null });
    const heard = await speechToText(new Uint8Array(await audio.arrayBuffer()), hint);
    return NextResponse.json({ ...heard, ms: Date.now() - t0 });
  } catch (e) {
    return NextResponse.json({ text: "", lang: null, error: (e as Error).message }, { status: 200 });
  }
}
