import { rateLimited, tooMany } from "@/lib/security";
import { NextResponse } from "next/server";
import { speechToText } from "@/lib/sarvam";
import type { Lang } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 30;

/** Transcribe one piece of speech while the person is still talking. */
export async function POST(req: Request) {
  // per-IP limit so a leaked link cannot drain the Groq/Sarvam credits
  if (rateLimited(req, "stt", 120)) return tooMany();
  const t0 = Date.now();
  try {
    const form = await req.formData();
    const lang = (["hi", "en", "kn"].includes(String(form.get("lang"))) ? form.get("lang") : "hi") as Lang;
    const audio = form.get("audio");
    if (!(audio instanceof Blob)) return NextResponse.json({ text: "" });
    const text = await speechToText(new Uint8Array(await audio.arrayBuffer()), lang);
    return NextResponse.json({ text, ms: Date.now() - t0 });
  } catch (e) {
    return NextResponse.json({ text: "", error: (e as Error).message }, { status: 200 });
  }
}
