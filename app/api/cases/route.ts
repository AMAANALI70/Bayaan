import { NextResponse } from "next/server";
import { createCase } from "@/lib/caseflow";
import { warmPhrases } from "@/lib/turnStream";
import { listCases } from "@/lib/store";
import type { Lang } from "@/lib/types";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const { lang } = (await req.json().catch(() => ({}))) as { lang?: Lang };
  const l: Lang = lang === "en" || lang === "kn" ? lang : "hi";
  const c = await createCase(l);
  warmPhrases(l); // voice the fixed acknowledgements now, so turns can answer instantly
  return NextResponse.json({ id: c.id });
}

export async function GET() {
  const cases = await listCases(200);
  return NextResponse.json({ cases });
}
