"use client";

import type { Lang } from "@/lib/types";

/** Error with the server's own message ("DAILY_LIMIT", "Too many requests…") so the UI can explain it. */
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string
  ) {
    super(message);
  }
}

export async function apiError(res: Response): Promise<ApiError> {
  const body = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
  return new ApiError(body.message || body.error || `request failed (${res.status})`, res.status, body.error);
}

/** Reads the server-sent events of /api/turn-stream as they arrive. */
export async function streamTurn(
  fields: { caseId: string; prefix?: string; text?: string; audio?: Blob | null; langs?: (Lang | null)[] },
  on: (event: string, data: Record<string, unknown>) => void
) {
  const form = new FormData();
  form.append("caseId", fields.caseId);
  if (fields.prefix) form.append("prefix", fields.prefix);
  if (fields.text) form.append("text", fields.text);
  if (fields.audio) form.append("audio", fields.audio, "speech.wav");
  if (fields.langs?.length) form.append("langs", fields.langs.map((l) => l ?? "").join(","));
  const res = await fetch("/api/turn-stream", { method: "POST", body: form });
  if (!res.ok || !res.body) throw await apiError(res);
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

/** Transcribe a piece of speech while the person is still talking; the server detects its language. */
export async function transcribePiece(wav: Blob, hint: Lang): Promise<{ text: string; lang: Lang | null }> {
  const form = new FormData();
  form.append("audio", wav, "piece.wav");
  form.append("hint", hint);
  try {
    const r = await fetch("/api/stt", { method: "POST", body: form });
    if (!r.ok) return { text: "", lang: null }; // rate limit: the final piece still goes through the turn
    const j = await r.json();
    return { text: (j.text as string) ?? "", lang: (j.lang as Lang | null) ?? null };
  } catch {
    return { text: "", lang: null };
  }
}

export function reportTrace(traceId: string | null, data: Record<string, number>) {
  if (!traceId) return;
  fetch("/api/trace", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ traceId, ...data }) }).catch(() => {});
}
