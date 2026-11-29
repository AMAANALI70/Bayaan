import "server-only";
import {
  ACK,
  FIXED,
  isFillerOnly,
  wantsToFinish,
  asCategory,
  asUrgency,
  mergeSlots,
  mustGet,
} from "./caseflow";
import { chatJSON, chatStream, extractJson } from "./llm";
import { KANNADA_VIA_ENGLISH, MAX_QUESTIONS, canonicalTopic, interviewMessages, interviewStreamMessages, missingEssentials, nextQuestionMessages, topicAnswered } from "./prompts";
import { cachedTts, speechToText, spokenKannada, textToSpeech, translate } from "./sarvam";
import { sarvamAvailable } from "./sarvamStatus";
import { saveCase } from "./store";
import { keyStatus } from "./config";
import { isMixed, langFromText, pickTurnLang, speechLang, stickyLang, styleLabel } from "./language";
import { newTrace, saveTrace } from "./trace";
import { LANGS, type CaseSlots, type Lang } from "./types";

export type Emit = (event: string, data: unknown) => void;

const DANGER_EN = "If you are in danger right now, please call 112 immediately. I am preparing your complaint.";
const DONE_EN = "I have what I need. I am now writing your complaint.";
const UNCLEAR_EN = "Sorry, I couldn't hear that clearly. Please say it again.";
const GO_AHEAD_EN = "Take your time. Please tell me what happened.";

/** Checked, fixed sentences (never generated) in the language the person is speaking. */
function fixedLine(kind: "done" | "danger" | "unclear" | "goAhead", lang: Lang) {
  if (lang === "en") return kind === "done" ? DONE_EN : kind === "danger" ? DANGER_EN : kind === "goAhead" ? GO_AHEAD_EN : UNCLEAR_EN;
  return FIXED[lang][kind];
}

const sttName = () => (sarvamAvailable() ? "Sarvam Saaras v4 (auto-detect)" : "Groq Whisper v3 (auto-detect)");
const ttsName = () => (sarvamAvailable() ? "Sarvam Bulbul v4-flash" : "device voice");

/**
 * Warm the cache with the fixed phrases of all three languages: the person may speak any of them.
 * The browser's language goes first; the other two follow a few seconds later so they never
 * compete with the first real turn for the voice API. (Cached phrases are kept per server.)
 */
export function warmPhrases(first: Lang = "en") {
  const warm = (lang: Lang) =>
    [...Object.values(ACK[lang]), fixedLine("done", lang), fixedLine("danger", lang), fixedLine("unclear", lang)].forEach((t) => void cachedTts(t, lang));
  warm(first);
  const rest = (Object.keys(LANGS) as Lang[]).filter((l) => l !== first);
  setTimeout(() => rest.forEach(warm), 4000).unref?.();
}

/**
 * One streamed conversational turn.
 * Events: start → heard → ack (cached voice, instant) → reply (question text) → state (slots)
 *         → audio (question voice) → timing → end
 */
export async function runTurnStream(
  caseId: string,
  input: { wav?: Uint8Array; prefix?: string; text?: string; langs?: (Lang | null)[] },
  emit: Emit
) {
  if (!keyStatus().ready) {
    emit("error", { message: "KEYS_NOT_SET" });
    return;
  }
  const c = await mustGet(caseId);
  const tr = newTrace(c.id, c.lang);
  const t0 = Date.now();
  emit("start", { traceId: tr.id });

  // ── LISTENING: only the last piece is transcribed now; earlier pieces were done while speaking
  tr.stages.stt = { status: "live", provider: sttName(), detail: input.prefix ? "last piece" : "whole utterance" };
  await saveTrace(tr);
  let finalPart = "";
  let finalLang: Lang | null = null;
  if (input.wav) {
    const heard = await speechToText(input.wav, c.lang).catch(() => ({ text: "", lang: null }));
    finalPart = heard.text;
    finalLang = heard.lang;
  }
  const userText = [input.prefix, finalPart, input.text].filter((s) => s && s.trim()).join(" ").trim();
  const heardMs = Date.now() - t0;

  // ── LANGUAGE: detected from the speech itself (no picker). The reply follows the person's language
  // AND style: Kannada with English words is answered in the same Kannada + English mix.
  const spoken = [...(input.langs ?? []), finalLang];
  const candidate: Lang = input.wav || spoken.some(Boolean) ? pickTurnLang(spoken, userText, c.lang) : langFromText(userText, c.lang);
  // a short answer full of names and numbers does not switch an ongoing Kannada/Hindi conversation to English
  const lang = stickyLang(candidate, c.lang, userText, c.turns.some((t) => t.role === "user"));
  const mixed = isMixed(userText);
  if (userText) {
    c.lang = lang;
    c.mixed = mixed;
  }
  tr.lang = lang;
  tr.stages.stt = { status: "done", ms: heardMs, provider: sttName(), detail: input.prefix ? "last piece only" : input.wav ? "whole utterance" : "typed" };
  tr.stages.language = { status: "done", detail: `${LANGS[lang].sarvam} · ${styleLabel(lang, mixed)} · auto-detected` };
  tr.userText = userText;
  emit("heard", { userText, ms: heardMs, lang, mixed });

  // nothing heard, or (before the person has told anything) only "um, uh, so, yeah…": invite them
  // to go on, without using up one of the questions
  const nothingYet = !c.turns.some((t) => t.role === "user");
  const onlyFiller = Boolean(userText) && nothingYet && isFillerOnly(userText);
  if (!userText || onlyFiller) {
    const msg = fixedLine(onlyFiller ? "goAhead" : "unclear", lang);
    emit("reply", { text: msg, ack: false, lang });
    emit("audio", { clips: await cachedTts(msg, lang), lang });
    emit("state", { done: false, slots: c.slots, urgency: c.urgency, category: c.category });
    tr.stages.llm = { status: "skipped", detail: onlyFiller ? "only filler words · not counted as a question" : "nothing heard" };
    tr.totalMs = Date.now() - t0;
    await saveTrace(tr, true);
    emit("end", {});
    return;
  }

  // ── SHORTCUT: the acknowledgement needs no model — cached voice, plays at once
  const first = c.questionsAsked === 0;
  const wantsFinish = wantsToFinish(userText);
  const ackText = ACK[lang][first ? "sorry" : wantsFinish ? "thanks" : "ok"];
  const ackP = cachedTts(ackText, lang).then((audio) => {
    emit("ack", { text: ackText, audio, lang });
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
  let replyLang: Lang = lang;
  let decided = false;
  // topics the model tried to repeat (the fallback must avoid them), and a "done" waiting for the facts check
  const blocked: { topics: string[] | null; wantDone: { urgency?: string } | null } = { topics: null, wantDone: null };
  let replyEn: string | null = null; // the English question, when Kannada wording is made from it
  let replyReady: Promise<void> = Promise.resolve();
  let knDetail = "";

  const asked = [...(c.askedTopics ?? [])];
  const decide = (meta: { urgency?: string; done?: boolean; topic?: string } | null, say: string | null, secondTry = false) => {
    urgency = asUrgency(meta?.urgency ?? c.urgency);
    topic = canonicalTopic(meta?.topic);
    // asked twice already, or asked before and already answered (c.slots = facts before this turn)
    const times = topic ? asked.filter((x) => x === topic).length : 0;
    // ...or the very same question again, word for word (the model sometimes labels it with another topic)
    const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
    // (saved assistant turns are "<ack> <question>", so compare the end)
    const sameAsBefore =
      Boolean(say && norm(say)) && c.turns.some((t) => t.role === "assistant" && (norm(t.text).endsWith(norm(say!)) || norm(t.text_en ?? "").endsWith(norm(say!))));
    const repeat = times >= 2 || (times >= 1 && topicAnswered(topic, c.slots)) || sameAsBefore;
    const forcedStop = wantsFinish || c.questionsAsked >= MAX_QUESTIONS || urgency === "immediate_danger";
    const modelDone = Boolean(meta?.done) || !say || say === "-";
    const stop = forcedStop || modelDone;
    // The model wants to finish: first check the required facts once this turn's DATA is in (below).
    // The "done" line is a cached voice, so waiting for DATA costs only the rest of the stream.
    if (modelDone && !forcedStop && !secondTry) {
      blocked.wantDone = { urgency: meta?.urgency };
      return;
    }
    // A repeat with questions left: ask the model once more for a DIFFERENT question (fallback call
    // below) instead of ending the interview — ending here once stopped before the items were asked.
    if (repeat && !stop && !secondTry) {
      blocked.topics = [...new Set([...(topic ? [topic] : []), ...asked.filter((x, i) => asked.indexOf(x) !== i)])];
      return;
    }
    done = stop || repeat;
    decided = true;
    const fixed = urgency === "immediate_danger" ? fixedLine("danger", lang) : done ? fixedLine("done", lang) : null;
    const question = fixed ?? say!.replace(/^[-–\s]+/, "").trim();
    const speak = (text: string) => {
      reply = text;
      replyAtMs = Date.now() - t0;
      tTts = Date.now();
      // the voice follows the reply's own script (a Kannada + English question gets the Kannada voice)
      replyLang = speechLang(reply, lang);
      // fixed sentences come from the cache; a fresh question is voiced now, while DATA is still streaming
      ttsP = fixed ? cachedTts(reply, replyLang) : textToSpeech(reply, replyLang).catch(() => []);
      emit("reply", { text: reply, done, urgency, ms: replyAtMs, lang: replyLang });
    };
    if (!fixed && lang === "kn" && KANNADA_VIA_ENGLISH) {
      // the model wrote the question in English: turn it into natural spoken Kannada (~0.3 s)
      replyEn = question;
      const tK = Date.now();
      replyReady = spokenKannada(question).then(({ text, via }) => {
        knDetail = `spoken Kannada via ${via} · ${Date.now() - tK} ms`;
        speak(text);
      });
    } else {
      speak(question);
    }
  };

  const tryEarly = () => {
    if (decided || blocked.topics || blocked.wantDone) return;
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
  if (!decided && !blocked.topics && !blocked.wantDone && buf.includes("SAY")) {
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

  // The model wanted to finish: only if every required fact is known (or was already asked about)
  // (also when a repeat is being replaced: the replacement must go after a missing fact, not end the interview)
  let mustAsk: string[] = [];
  if (!decided && (blocked.wantDone || blocked.topics)) {
    const merged = slots ? mergeSlots(c.slots, slots) : c.slots;
    mustAsk = missingEssentials(merged, asCategory(category, c.category), asked).filter((t) => !blocked.topics?.includes(t));
    if (blocked.wantDone && slots && !mustAsk.length) decide({ urgency: blocked.wantDone.urgency, done: true }, null, true);
  }

  // The stream already brought this turn's facts, only its question has to be replaced (a repeat, or
  // "done" while a required fact is missing): one SMALL question-only call on the fast model
  if (!decided && slots && (blocked.topics || mustAsk.length)) {
    tr.stages.guards = {
      status: "done",
      detail: mustAsk.length ? `not done yet · still missing ${mustAsk.join(", ")}` : `repeat of ${blocked.topics!.join(", ")} · asked for another question`,
    };
    try {
      const merged = { ...c, slots: mergeSlots(c.slots, slots), askedTopics: asked };
      const { data } = await chatJSON<{ next_question_en: string | null; question_topic?: string | null; done: boolean }>(
        nextQuestionMessages(merged, userText, blocked.topics ?? [], mustAsk),
        { prefer: "small", maxTokens: 400, temperature: 0.2 }
      );
      let q = data.next_question_en;
      if (q && lang === "hi") q = await translate(q, "en", "hi").catch(() => q); // Kannada is reworded in decide()
      decide({ urgency, done: data.done && !mustAsk.length, topic: data.question_topic ?? undefined }, q, true);
    } catch (e) {
      console.warn("[turn] replacement question failed:", (e as Error).message);
    }
  }

  // Fallback: the stream broke or the format was not followed (or the small call failed) → one plain JSON call
  if (!decided || !slots) {
    tr.stages.guards = {
      status: "done",
      detail: mustAsk.length
        ? `not done yet · still missing ${mustAsk.join(", ")}`
        : blocked.topics
          ? `repeat of ${blocked.topics.join(", ")} · asked for another question`
          : "format fallback used",
    };
    const { data, provider: p } = await chatJSON<{
      slots: Partial<CaseSlots>;
      category: string;
      urgency: string;
      next_question_en: string | null;
      next_question_local?: string | null;
      question_topic?: string | null;
      done: boolean;
    }>(interviewMessages(c, userText, blocked.topics ?? [], mustAsk));
    provider = provider || p;
    slots = data.slots;
    category = data.category;
    if (!decided)
      decide(
        { urgency: data.urgency, done: data.done, topic: data.question_topic ?? undefined },
        // Kannada wording is made from the English question (see decide)
        lang === "en" || (lang === "kn" && KANNADA_VIA_ENGLISH) ? data.next_question_en : data.next_question_local ?? data.next_question_en,
        true // second try: a repeat now ends the interview
      );
  }
  await replyReady; // Kannada wording, if any, is ready before the turn is saved
  const llmMs = Date.now() - tL;
  tr.stages.llm = {
    status: "done",
    ms: llmMs,
    provider: provider || "Groq",
    detail: [`first token ${firstTokenMs} ms`, `question at ${replyAtMs} ms`, knDetail].filter(Boolean).join(" · "),
  };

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
  c.turns.push({ role: "assistant", text: `${ackText} ${reply}`, text_en: `${ackText} ${replyEn ?? reply}`, at: Date.now() });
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
  emit("audio", { clips, lang: replyLang });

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
