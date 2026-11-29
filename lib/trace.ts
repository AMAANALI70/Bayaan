import "server-only";
import { kvGet, kvSet } from "./store";

/** One stage of one turn, as the pipeline dashboard draws it. */
export interface Stage {
  status: "pending" | "live" | "done" | "skipped" | "error";
  ms?: number;
  provider?: string;
  detail?: string;
}

export type StageKey =
  | "caller"
  | "vad"
  | "chunks"
  | "stt"
  | "language"
  | "shortcut"
  | "llm"
  | "guards"
  | "tts"
  | "hears"
  | "draft"
  | "portal"
  | "telegram";

export interface TurnTrace {
  id: string;
  caseId: string;
  lang: string;
  kind: "turn" | "draft" | "file";
  startedAt: number;
  updatedAt: number;
  stages: Partial<Record<StageKey, Stage>>;
  totalMs?: number; // server: request in → reply audio ready
  hearMs?: number; // client: user stopped → first audio playing
  userText?: string;
  replyText?: string;
}

const LATEST = "trace:latest";
const HISTORY = "trace:history";

export function newTrace(caseId: string, lang: string, kind: TurnTrace["kind"] = "turn"): TurnTrace {
  const now = Date.now();
  return { id: `${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`, caseId, lang, kind, startedAt: now, updatedAt: now, stages: {} };
}

/** Save the trace; cheap enough to call at every stage change. */
export async function saveTrace(t: TurnTrace, final = false) {
  t.updatedAt = Date.now();
  await kvSet(LATEST, t);
  if (final) {
    const hist = (await kvGet<TurnTrace[]>(HISTORY)) ?? [];
    const next = [t, ...hist.filter((h) => h.id !== t.id)].slice(0, 30);
    await kvSet(HISTORY, next, 24 * 3600);
  }
}

export async function patchClient(id: string, client: { hearMs?: number; vadMs?: number; speechMs?: number; chunks?: number }) {
  const fix = (t: TurnTrace) => {
    if (t.id !== id) return t;
    if (client.speechMs != null) t.stages.caller = { status: "done", ms: client.speechMs, detail: "speaking" };
    if (client.vadMs != null) t.stages.vad = { status: "done", ms: client.vadMs, detail: "end of speech" };
    if (client.chunks != null)
      t.stages.chunks = { status: "done", detail: `${client.chunks} piece${client.chunks === 1 ? "" : "s"} transcribed while speaking` };
    if (client.hearMs != null) {
      t.hearMs = client.hearMs;
      t.stages.hears = { status: "done", ms: client.hearMs };
    }
    return t;
  };
  const latest = await kvGet<TurnTrace>(LATEST);
  if (latest?.id === id) await kvSet(LATEST, fix(latest));
  const hist = (await kvGet<TurnTrace[]>(HISTORY)) ?? [];
  if (hist.some((h) => h.id === id)) await kvSet(HISTORY, hist.map(fix), 24 * 3600);
}

export async function latestTrace() {
  return {
    latest: await kvGet<TurnTrace>(LATEST),
    history: (await kvGet<TurnTrace[]>(HISTORY)) ?? [],
  };
}

/** Mark a stage on the latest trace of this case (draft, portal, telegram happen after the turns). */
export async function markCaseStage(caseId: string, key: StageKey, stage: Stage) {
  const latest = await kvGet<TurnTrace>(LATEST);
  if (!latest || latest.caseId !== caseId) return;
  latest.stages[key] = stage;
  latest.updatedAt = Date.now();
  await kvSet(LATEST, latest);
}
