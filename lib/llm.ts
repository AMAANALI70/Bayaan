import "server-only";

/**
 * OpenAI-compatible chat client with provider fallback:
 *   1. GitHub Models  (GITHUB_TOKEN — fine-grained PAT with "Models: read")
 *   2. Groq           (GROQ_API_KEY)
 *   3. Sarvam LLM     (SARVAM_API_KEY)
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
}

function providers(): Provider[] {
  const list: Provider[] = [];
  if (process.env.GITHUB_TOKEN) {
    list.push({
      name: "github",
      url: "https://models.github.ai/inference/chat/completions",
      headers: {
        Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
      },
      model: process.env.GITHUB_MODEL || "openai/gpt-4.1",
      jsonMode: true,
    });
  }
  if (process.env.GROQ_API_KEY) {
    list.push({
      name: "groq",
      url: "https://api.groq.com/openai/v1/chat/completions",
      headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}` },
      model: process.env.GROQ_MODEL || "llama-3.3-70b-versatile",
      jsonMode: true,
    });
  }
  if (process.env.SARVAM_API_KEY && process.env.SARVAM_LLM_MODEL) {
    list.push({
      name: "sarvam",
      url: "https://api.sarvam.ai/v1/chat/completions",
      headers: {
        Authorization: `Bearer ${process.env.SARVAM_API_KEY}`,
        "api-subscription-key": process.env.SARVAM_API_KEY,
      },
      model: process.env.SARVAM_LLM_MODEL,
      jsonMode: false,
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
  opts: { temperature?: number; maxTokens?: number } = {}
): Promise<{ data: T; provider: string }> {
  const list = providers();
  if (!list.length) throw new Error("No LLM provider configured. Set GITHUB_TOKEN or GROQ_API_KEY in .env.local");
  const errors: string[] = [];
  for (const p of list) {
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
        }),
        signal: AbortSignal.timeout(45_000),
      });
      if (!res.ok) {
        errors.push(`${p.name} ${res.status}: ${(await res.text()).slice(0, 300)}`);
        continue;
      }
      const body = await res.json();
      const content: string = body.choices?.[0]?.message?.content ?? "";
      return { data: extractJson<T>(content), provider: p.name };
    } catch (e) {
      errors.push(`${p.name}: ${(e as Error).message}`);
    }
  }
  throw new Error("All LLM providers failed → " + errors.join(" | "));
}
