import "server-only";
import { reportSarvamFailure, sarvamAvailable } from "./sarvamStatus";

/**
 * OpenAI-compatible chat client with provider fallback:
 *   1. Groq            (GROQ_API_KEY, openai/gpt-oss-120b)
 *   2. Optional extra  (EXTRA_LLM_URL/KEY/MODEL — any OpenAI-compatible endpoint)
 *   3. Sarvam LLM      (SARVAM_API_KEY, sarvam-105b)
 * (GitHub Models was retired on 2026-07-30, so it is not an option.)
 * The first provider that answers wins; rate limits / errors fall through to the next.
 */

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

interface Provider {
  name: string;
  url: string;
  headers: Record<string, string>;
  model: string;
  jsonMode: boolean;
  extra?: Record<string, unknown>;
}

function providers(): Provider[] {
  const list: Provider[] = [];
  if (process.env.GROQ_API_KEY) {
    list.push({
      name: "groq",
      url: "https://api.groq.com/openai/v1/chat/completions",
      headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}` },
      model: process.env.GROQ_MODEL || "openai/gpt-oss-120b",
      jsonMode: true,
      extra: { reasoning_effort: "low" },
    });
    // Second Groq model = separate rate-limit bucket on the free tier
    list.push({
      name: "groq-small",
      url: "https://api.groq.com/openai/v1/chat/completions",
      headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}` },
      model: process.env.GROQ_FALLBACK_MODEL || "openai/gpt-oss-20b",
      jsonMode: true,
      extra: { reasoning_effort: "low" },
    });
  }
  // Any other OpenAI-compatible endpoint (e.g. Azure AI Foundry / OpenRouter) as an optional slot
  if (process.env.EXTRA_LLM_URL && process.env.EXTRA_LLM_KEY && process.env.EXTRA_LLM_MODEL) {
    list.push({
      name: "extra",
      url: process.env.EXTRA_LLM_URL,
      headers: { Authorization: `Bearer ${process.env.EXTRA_LLM_KEY}` },
      model: process.env.EXTRA_LLM_MODEL,
      jsonMode: true,
    });
  }
  if (sarvamAvailable() && process.env.SARVAM_LLM_MODEL !== "off") {
    list.push({
      name: "sarvam",
      url: "https://api.sarvam.ai/v1/chat/completions",
      headers: {
        Authorization: `Bearer ${process.env.SARVAM_API_KEY}`,
        "api-subscription-key": process.env.SARVAM_API_KEY ?? "",
      },
      model: process.env.SARVAM_LLM_MODEL || "sarvam-105b",
      jsonMode: true,
      extra: { reasoning_effort: "low" },
    });
  }
  return list;
}

export function extractJson<T>(text: string): T {
  let t = text.trim();
  // strip <think> blocks some reasoning models emit
  t = t.replace(/<think>[\s\S]*?<\/think>/g, "").trim();
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fence) t = fence[1].trim();
  const start = t.indexOf("{");
  const end = t.lastIndexOf("}");
  if (start >= 0 && end > start) t = t.slice(start, end + 1);
  return JSON.parse(t) as T;
}

export async function chatJSON<T>(
  messages: ChatMessage[],
  opts: { temperature?: number; maxTokens?: number; prefer?: "small" } = {}
): Promise<{ data: T; provider: string }> {
  let list = providers();
  if (opts.prefer === "small") {
    // translation etc. → use the small model's own rate-limit bucket first
    list = [...list.filter((p) => p.name === "groq-small"), ...list.filter((p) => p.name !== "groq-small")];
  }
  if (!list.length) throw new Error("No LLM provider configured. Set GROQ_API_KEY (or SARVAM_API_KEY) in .env.local");
  const errors: string[] = [];
  for (const p of list) {
    for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(p.url, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...p.headers },
        body: JSON.stringify({
          model: p.model,
          messages,
          temperature: opts.temperature ?? 0.2,
          max_tokens: opts.maxTokens ?? 2000,
          ...(p.jsonMode ? { response_format: { type: "json_object" } } : {}),
          ...(p.extra ?? {}),
        }),
        signal: AbortSignal.timeout(45_000),
      });
      if (!res.ok) {
        const body = await res.text();
        if (p.name === "sarvam") reportSarvamFailure(res.status, body);
        errors.push(`${p.name} ${res.status}: ${body.slice(0, 200)}`);
        if (res.status === 429) {
          // Groq tells us how long to wait: "Please try again in 592.5ms" / "in 1.2s"
          const m = body.match(/try again in ([\d.]+)(ms|s)/i);
          const waitMs = m ? parseFloat(m[1]) * (m[2] === "s" ? 1000 : 1) : Infinity;
          if (waitMs <= 1500) {
            await new Promise((r) => setTimeout(r, waitMs + 150));
            continue; // retry same provider
          }
        }
        break; // next provider
      }
      const body = await res.json();
      const content: string = body.choices?.[0]?.message?.content ?? "";
      return { data: extractJson<T>(content), provider: p.name };
    } catch (e) {
      errors.push(`${p.name}: ${(e as Error).message}`);
      break;
    }
    }
  }
  throw new Error("All LLM providers failed → " + errors.join(" | "));
}

/**
 * Streaming chat: yields content deltas as they arrive (token by token).
 * Falls through to the next provider only if one fails before producing any content.
 */
export async function* chatStream(
  messages: ChatMessage[],
  opts: { temperature?: number; maxTokens?: number; onProvider?: (name: string, model: string) => void } = {}
): AsyncGenerator<string> {
  const list = providers();
  const errors: string[] = [];
  for (const p of list) {
    let produced = false;
    try {
      const res = await fetch(p.url, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...p.headers },
        body: JSON.stringify({
          model: p.model,
          messages,
          stream: true,
          temperature: opts.temperature ?? 0.2,
          max_tokens: opts.maxTokens ?? 1200,
          ...(p.extra ?? {}),
        }),
        signal: AbortSignal.timeout(30_000),
      });
      if (!res.ok || !res.body) {
        const body = await res.text();
        if (p.name === "sarvam") reportSarvamFailure(res.status, body);
        errors.push(`${p.name} ${res.status}: ${body.slice(0, 160)}`);
        continue;
      }
      opts.onProvider?.(p.name, p.model);
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let nl: number;
        while ((nl = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, nl).trim();
          buf = buf.slice(nl + 1);
          if (!line.startsWith("data:")) continue;
          const payload = line.slice(5).trim();
          if (payload === "[DONE]") return;
          try {
            const delta = JSON.parse(payload).choices?.[0]?.delta?.content;
            if (delta) {
              produced = true;
              yield delta as string;
            }
          } catch {
            /* keep-alive or partial line */
          }
        }
      }
      return;
    } catch (e) {
      errors.push(`${p.name}: ${(e as Error).message}`);
      if (produced) throw e; // mid-stream failure: caller falls back
    }
  }
  throw new Error("All LLM providers failed (stream) → " + errors.join(" | "));
}
