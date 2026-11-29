import { rateLimited, tooMany } from "@/lib/security";
import { budgetExceeded, overBudget } from "@/lib/budget";
import { langFromCode } from "@/lib/language";
import { runTurnStream } from "@/lib/turnStream";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

/** Server-sent events: the reply arrives in pieces (ack → question text → slots → voice). */
export async function POST(req: Request) {
  // per-IP limit so a leaked link cannot drain the Groq/Sarvam credits
  if (rateLimited(req, "ai", 60)) return tooMany();
  if (await overBudget("turn")) return budgetExceeded();
  const form = await req.formData();
  const caseId = String(form.get("caseId") || "");
  const prefix = String(form.get("prefix") || "");
  // languages the server already detected for the pieces transcribed while the person was talking
  const langs = String(form.get("langs") || "").split(",").map((l) => langFromCode(l));
  const text = form.get("text");
  const audio = form.get("audio");
  const wav = audio instanceof Blob && audio.size > 44 ? new Uint8Array(await audio.arrayBuffer()) : undefined;

  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const emit = (event: string, data: unknown) => {
        try {
          controller.enqueue(enc.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
        } catch {
          /* client went away */
        }
      };
      try {
        await runTurnStream(caseId, { wav, prefix, langs, text: typeof text === "string" ? text : undefined }, emit);
      } catch (e) {
        console.error(e);
        emit("error", { message: (e as Error).message });
      }
      controller.close();
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
      Connection: "keep-alive",
    },
  });
}
