import { NextResponse } from "next/server";
import { latestTrace, patchClient, type TurnTrace } from "@/lib/trace";
import { hasOfficerPin, rateLimited, tooMany } from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Timings and stages are public (they prove the speed); what people said is not. */
const redact = (t: TurnTrace | null) => (t ? { ...t, userText: undefined, replyText: undefined, textHidden: Boolean(t.userText || t.replyText) } : t);

/** Dashboard reads the latest turn and recent history. The words are shown only with the officer PIN. */
export async function GET(req: Request) {
  if (rateLimited(req, "trace-read", 240)) return tooMany();
  const data = await latestTrace();
  const body = hasOfficerPin(req) ? data : { ...data, latest: redact(data.latest), history: data.history.map(redact) };
  return NextResponse.json(body, { headers: { "Cache-Control": "no-store" } });
}

/** The browser reports what only it can measure: speaking time, end-of-speech wait, time to first sound. */
export async function POST(req: Request) {
  if (rateLimited(req, "trace-write", 120)) return tooMany();
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const traceId = typeof body.traceId === "string" && /^[a-z0-9-]{4,40}$/.test(body.traceId) ? body.traceId : "";
  const num = (k: string) => (typeof body[k] === "number" && Number.isFinite(body[k]) && (body[k] as number) >= 0 && (body[k] as number) < 600_000 ? (body[k] as number) : undefined);
  if (traceId) await patchClient(traceId, { hearMs: num("hearMs"), vadMs: num("vadMs"), speechMs: num("speechMs"), chunks: num("chunks") });
  return NextResponse.json({ ok: true });
}
