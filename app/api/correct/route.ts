import { rateLimited, tooMany } from "@/lib/security";
import { NextResponse } from "next/server";
import { applyCorrection } from "@/lib/caseflow";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: Request) {
  // per-IP limit so a leaked link cannot drain the Groq/Sarvam credits
  if (rateLimited(req, "ai", 60)) return tooMany();
  try {
    const form = await req.formData();
    const caseId = String(form.get("caseId") || "");
    const audio = form.get("audio");
    const text = form.get("text");
    const wav = audio instanceof Blob ? new Uint8Array(await audio.arrayBuffer()) : undefined;
    const r = await applyCorrection(caseId, { wav, text: typeof text === "string" ? text : undefined });
    return NextResponse.json(r);
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
