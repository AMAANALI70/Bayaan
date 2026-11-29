import "server-only";
import {
  ACK,
  FINISH_RE,
  FIXED,
  asCategory,
  asUrgency,
  mergeSlots,
  mustGet,
} from "./caseflow";
import { chatJSON, chatStream, extractJson } from "./llm";
import { MAX_QUESTIONS, interviewMessages, interviewStreamMessages } from "./prompts";
import { cachedTts, speechToText, textToSpeech } from "./sarvam";
import { sarvamAvailable } from "./sarvamStatus";
import { saveCase } from "./store";
import { keyStatus } from "./config";
import { newTrace, saveTrace } from "./trace";
import { LANGS, type CaseSlots, type Lang } from "./types";

export type Emit = (event: string, data: unknown) => void;

const DANGER_EN = "If you are in danger right now, please call 112 immediately. I am preparing your complaint.";
const DONE_EN = "I have what I need. I am now writing your complaint.";
const UNCLEAR_EN = "Sorry, I couldn't hear that clearly. Please say it again.";

const sttName = () => (sarvamAvailable() ? "Sarvam Saaras v4" : "Groq Whisper v3");
const ttsName = () => (sarvamAvailable() ? "Sarvam Bulbul v4-flash" : "device voice");

/** Warm the cache with the fixed phrases of a language (called when a case starts). */
export function warmPhrases(lang: Lang) {
  const list = lang === "en" ? [...Object.values(ACK.en), DONE_EN, DANGER_EN, UNCLEAR_EN] : [...Object.values(ACK[lang]), ...Object.values(FIXED[lang])];
  list.forEach((t) => void cachedTts(t, lang));
}

/**
 * One streamed conversational turn.
 * Events: start → heard → ack (cached voice, instant) → reply (question text) → state (slots)
 *         → audio (question voice) → timing → end
 */
export async function runTurnStream(
  caseId: string,
  input: { wav?: Uint8Array; prefix?: string; text?: string },
  emit: Emit
) {
  if (!keyStatus().ready) {
    emit("error", { message: "KEYS_NOT_SET" });
    return;
  }
  const c = await mustGet(caseId);
  const lang = c.lang;
  const tr = newTrace(c.id, lang);
  const t0 = Date.now();
  emit("start", { traceId: tr.id });

  // ── LISTENING: only the last piece is transcribed now; earlier pieces were done while speaking
  tr.stages.stt = { status: "live", provider: sttName(), detail: input.prefix ? "last piece" : "whole utterance" };
  await saveTrace(tr);
  let finalPart = "";
  if (input.wav) finalPart = await speechToText(input.wav, lang).catch(() => "");
  const userText = [input.prefix, finalPart, input.text].filter((s) => s && s.trim()).join(" ").trim();
  const heardMs = Date.now() - t0;
  tr.stages.stt = { status: "done", ms: heardMs, provider: sttName(), detail: input.prefix ? "last piece only" : input.wav ? "whole utterance" : "typed" };
  tr.stages.language = { status: "done", detail: `${LANGS[lang].sarvam} · ${LANGS[lang].label}` };
  tr.userText = userText;
  emit("heard", { userText, ms: heardMs });

  if (!userText) {
    const msg = lang === "en" ? UNCLEAR_EN : FIXED[lang].unclear;
    emit("reply", { text: msg, ack: false });
    emit("audio", { clips: await cachedTts(msg, lang) });
    emit("state", { done: false, slots: c.slots, urgency: c.urgency, category: c.category });
    tr.stages.llm = { status: "skipped", detail: "nothing heard" };
    tr.totalMs = Date.now() - t0;
    await saveTrace(tr, true);
    emit("end", {});
    return;
  }

  // ── SHORTCUT: the acknowledgement needs no model — cached voice, plays at once
  const first = c.questionsAsked === 0;
  const wantsFinish = FINISH_RE.test(userText);
  const ackText = ACK[lang][first ? "sorry" : wantsFinish ? "thanks" : "ok"];
  const ackP = cachedTts(ackText, lang).then((audio) => {
    emit("ack", { text: ackText, audio });
    tr.stages.shortcut = { status: "done", ms: Date.now() - t0, detail: wantsFinish ? "finish phrase · cached reply" : "cached acknowledgement" };
  });

  c.turns.push({ role: "user", text: userText, text_en: userText, at: Date.now() });

  // ── LLM, streamed token by token
  tr.stages.llm = { status: "live", provider: "Groq" };
  await saveTrace(tr);
  const tL = Date.now();
  let firstTokenMs = 0;
  let buf = "";
  let provider = "";
  let reply: string | null = null;
  let replyAtMs = 0;
  let done = false;
  let urgency = c.urgency;
  let topic: string | null = null;
  let ttsP: Promise<string[]> | null = null;
  let tTts = 0;

  const asked = [...(c.askedTopics ?? [])];
  const decide = (meta: { urgency?: string; done?: boolean; topic?: string } | null, say: string | null) => {
    urgency = asUrgency(meta?.urgency ?? c.urgency);
    topic = meta?.topic && meta.topic !== "none" ? meta.topic : null;
    const repeat = topic ? asked.filter((x) => x === topic).length >= 2 : false;
    done =
      Boolean(meta?.done) || wantsFinish || repeat || !say || say === "-" || c.questionsAsked >= MAX_QUESTIONS || urgency === "immediate_danger";
    if (urgency === "immediate_danger") reply = lang === "en" ? DANGER_EN : FIXED[lang].danger;
    else if (done) reply = lang === "en" ? DONE_EN : FIXED[lang].done;
    else reply = say!.replace(/^[-–\s]+/, "").trim();
    replyAtMs = Date.now() - t0;
    tTts = Date.now();
    // fixed sentences come from the cache; a fresh question is voiced now, while DATA is still streaming
    ttsP = done || urgency === "immediate_danger" ? cachedTts(reply, lang) : textToSpeech(reply, lang).catch(() => []);
    emit("reply", { text: reply, done, urgency, ms: replyAtMs });
  };

  const tryEarly = () => {
    if (reply !== null) return;
    const lines = buf.split("\n");
    const sayIdx = lines.findIndex((l) => l.trimStart().startsWith("SAY"));
    if (sayIdx < 0 || lines.length <= sayIdx + 1) return; // SAY line not finished yet
    const metaLine = lines.find((l) => l.trimStart().startsWith("META"));
    let meta = null;
    try {
      meta = metaLine ? JSON.parse(metaLine.slice(metaLine.indexOf("{"))) : null;
    } catch {
      meta = null;
    }
    const say = lines[sayIdx].trimStart().replace(/^SAY:?\s*/, "").trim();
    decide(meta, say);
  };

  try {
    for await (const d of chatStream(interviewStreamMessages(c, userText), { onProvider: (_n, m) => (provider = m) })) {
      if (!firstTokenMs) firstTokenMs = Date.now() - tL;
      buf += d;
      tryEarly();
    }
  } catch (e) {
    console.warn("[turn] stream failed:", (e as Error).message);
  }
  if (reply === null && buf.includes("SAY")) {
    buf += "\n";
    tryEarly();
  }

  let slots: Partial<CaseSlots> | undefined;
  let category: string | undefined;
  const dataLine = buf.split("\n").find((l) => l.trimStart().startsWith("DATA"));
  if (dataLine) {
    try {
      const data = extractJson<{ slots?: Partial<CaseSlots>; category?: string }>(dataLine.slice(dataLine.indexOf("{")));
      slots = data.slots;
      category = data.category;
    } catch {
      /* fall through */
    }
  }

  // Fallback: the stream broke or the format was not followed → one plain JSON call
  if (reply === null || !slots) {
    tr.stages.guards = { status: "done", detail: "format fallback used" };
    const { data, provider: p } = await chatJSON<{
      slots: Partial<CaseSlots>;
      category: string;
      urgency: string;
      next_question_en: string | null;
      next_question_local?: string | null;
      question_topic?: string | null;
      done: boolean;
    }>(interviewMessages(c, userText));
    provider = provider || p;
    slots = data.slots;
    category = data.category;
    if (reply === null) decide({ urgency: data.urgency, done: data.done, topic: data.question_topic ?? undefined }, lang === "en" ? data.next_question_en : data.next_question_local ?? data.next_question_en);
  }
  const llmMs = Date.now() - tL;
  tr.stages.llm = { status: "done", ms: llmMs, provider: provider || "Groq", detail: `first token ${firstTokenMs} ms · question at ${replyAtMs} ms` };

  if (process.env.BAYAAN_DEBUG === "1") console.log("[turn:raw]", JSON.stringify(buf.slice(0, 900)));
  // ── GUARDS + state
  c.slots = mergeSlots(c.slots, slots);
  c.category = asCategory(category, c.category);
  c.urgency = urgency;
  if (!done) {
    c.questionsAsked += 1;
    if (topic) asked.push(topic);
    c.askedTopics = asked;
  }
  c.interviewDone = done;
  c.turns.push({ role: "assistant", text: `${ackText} ${reply}`, text_en: `${ackText} ${reply}`, at: Date.now() });
  await saveCase(c);
  tr.stages.guards = tr.stages.guards ?? {
    status: "done",
    detail: [wantsFinish && "finish phrase", topic && `topic: ${topic}`, "facts only from what was said"].filter(Boolean).join(" · "),
  };
  tr.replyText = `${ackText} ${reply}`;
  emit("state", { done, urgency: c.urgency, category: c.category, slots: c.slots });
  await saveTrace(tr);

  // ── TTS (started at the SAY line)
  tr.stages.tts = { status: "live", provider: ttsName() };
  const clips = ttsP ? await ttsP : [];
  await ackP;
  tr.stages.tts = { status: "done", ms: Date.now() - tTts, provider: clips.length ? ttsName() : "device voice" };
  emit("audio", { clips });

  tr.totalMs = Date.now() - t0;
  const timing = { heard: heardMs, firstToken: firstTokenMs, reply: replyAtMs, llm: llmMs, tts: tr.stages.tts.ms, total: tr.totalMs };
  emit("timing", timing);
  await saveTrace(tr, true);

  // Safety net, after the reply is already voiced: if the streamed facts came back empty,
  // run the full extraction once more so nothing the person said is lost.
  const captured = Object.values(c.slots).some((v) => (typeof v === "string" ? v.trim() : Array.isArray(v) ? v.some((x) => x.item) : v && typeof v === "object" && Object.values(v).some(Boolean)));
  if (!captured || !c.slots.narrative) {
    try {
      const fresh = await mustGet(caseId);
      const { data } = await chatJSON<{ slots: Partial<CaseSlots>; category: string }>(interviewMessages(fresh, userText));
      fresh.slots = mergeSlots(fresh.slots, data.slots);
      fresh.category = asCategory(data.category, fresh.category);
      await saveCase(fresh);
      emit("state", { done: fresh.interviewDone, urgency: fresh.urgency, category: fresh.category, slots: fresh.slots });
      tr.stages.guards = { status: "done", detail: "facts re-extracted after the reply" };
      await saveTrace(tr, true);
    } catch {
      /* keep what we have */
    }
  }
  emit("end", {});
}
