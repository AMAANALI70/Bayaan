import "server-only";
import { kvIncr } from "./store";

/**
 * Daily budget for the whole server, on top of the per-IP rate limits in lib/security.ts.
 * Per-IP limits stop one heavy user; this stops many users (or a script with rotating IPs)
 * from spending all the Sarvam / Groq credits in one day.
 *   BAYAAN_DAILY_TURNS  conversation turns, drafts, corrections, voiced lines   (default 600, 0 = no limit)
 *                       600 keeps inside Groq's free tier (~1,000 requests a day, 8,000 tokens a minute)
 *   BAYAAN_DAILY_STT    speech-to-text pieces                                 (default 8000, 0 = no limit)
 * The counter lives in Upstash Redis when configured (shared, survives restarts), else in memory.
 */
export type BudgetKind = "turn" | "stt";

const limit = (kind: BudgetKind) => {
  const raw = kind === "turn" ? process.env.BAYAAN_DAILY_TURNS : process.env.BAYAAN_DAILY_STT;
  const n = Number(raw ?? (kind === "turn" ? 600 : 8000));
  return Number.isFinite(n) ? n : 0;
};

/** Counts one use; true once today's limit is passed. The day rolls over at midnight IST. */
export async function overBudget(kind: BudgetKind): Promise<boolean> {
  const max = limit(kind);
  if (max <= 0) return false;
  const day = new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);
  const used = await kvIncr(`budget:${kind}:${day}`, 36 * 3600);
  return used > max;
}

export function budgetExceeded() {
  return Response.json(
    { error: "DAILY_LIMIT", message: "The public demo has reached today's limit. Please try again tomorrow, or run it yourself with docker compose." },
    { status: 429 }
  );
}
