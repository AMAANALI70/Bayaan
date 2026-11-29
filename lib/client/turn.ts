"use client";

/** Reads the server-sent events of /api/turn-stream as they arrive. */
export async function streamTurn(
  fields: { caseId: string; prefix?: string; text?: string; audio?: Blob | null },
  on: (event: string, data: Record<string, unknown>) => void
) {
  const form = new FormData();
  form.append("caseId", fields.caseId);
  if (fields.prefix) form.append("prefix", fields.prefix);
  if (fields.text) form.append("text", fields.text);
  if (fields.audio) form.append("audio", fields.audio, "speech.wav");
  const res = await fetch("/api/turn-stream", { method: "POST", body: form });
  if (!res.ok || !res.body) throw new Error(`turn failed (${res.status})`);
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i: number;
    while ((i = buf.indexOf("\n\n")) >= 0) {
      const block = buf.slice(0, i);
      buf = buf.slice(i + 2);
      const event = block.match(/^event: (.*)$/m)?.[1];
      const data = block.match(/^data: (.*)$/m)?.[1];
      if (!event) continue;
      let parsed: Record<string, unknown> = {};
      try {
        parsed = data ? JSON.parse(data) : {};
      } catch {
        /* ignore */
      }
      if (event === "error") throw new Error(String(parsed.message ?? "turn failed"));
      on(event, parsed);
    }
  }
}

/** Transcribe a piece of speech while the person is still talking. */
export async function transcribePiece(wav: Blob, lang: string): Promise<string> {
  const form = new FormData();
  form.append("audio", wav, "piece.wav");
  form.append("lang", lang);
  try {
    const r = await fetch("/api/stt", { method: "POST", body: form }).then((x) => x.json());
    return (r.text as string) ?? "";
  } catch {
    return "";
  }
}

export function reportTrace(traceId: string | null, data: Record<string, number>) {
  if (!traceId) return;
  fetch("/api/trace", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ traceId, ...data }) }).catch(() => {});
}
