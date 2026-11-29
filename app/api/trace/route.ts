import { NextResponse } from "next/server";
import { latestTrace, patchClient } from "@/lib/trace";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Dashboard reads the latest turn and recent history. */
export async function GET() {
  return NextResponse.json(await latestTrace(), { headers: { "Cache-Control": "no-store" } });
}

/** The browser reports what only it can measure: speaking time, end-of-speech wait, time to first sound. */
export async function POST(req: Request) {
  const { traceId, ...client } = await req.json();
  if (traceId) await patchClient(String(traceId), client);
  return NextResponse.json({ ok: true });
}
