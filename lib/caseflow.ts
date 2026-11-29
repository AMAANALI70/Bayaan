import "server-only";
import { chatJSON } from "./llm";
import { candidateSections, isKnownSection } from "./legal";
import { correctionMessages, draftMessages, interviewMessages, MAX_QUESTIONS, RIGHTS_EN, RIGHTS_LOCAL, RIGHTS_SCRIPT_EN, KANNADA_VIA_ENGLISH, canonicalTopic, topicAnswered } from "./prompts";
import { speechToText, spokenKannada, textToSpeech, translate, translateFields } from "./sarvam";
import { sarvamAvailable } from "./sarvamStatus";
import { isMixed, langFromText, speechLang, stickyLang } from "./language";
import { getCase, newCaseId, saveCase } from "./store";
import { notifyCase } from "./telegram";
import { markCaseStage } from "./trace";
import type { CaseRecord, CaseSlots, CaseStatus, Category, Draft, Lang, Urgency } from "./types";

export const CATS: Category[] = [
  "theft", "snatching", "robbery", "burglary", "assault", "threat", "cyber_fraud", "cheating",
  "harassment_women", "stalking", "domestic_violence", "property_damage", "trespass",
  "missing_person", "kidnapping", "other",
];
export const asCategory = (c: unknown, fallback: Category): Category =>
  CATS.includes(c as Category) ? (c as Category) : fallback;
export const asUrgency = (u: unknown): Urgency =>
  u === "immediate_danger" || u === "urgent" ? u : "normal";

export const ACK: Record<Lang, { sorry: string; ok: string; thanks: string }> = {
  en: { sorry: "I'm sorry this happened to you.", ok: "Okay.", thanks: "Thank you." },
  hi: { sorry: "मुझे बहुत अफ़सोस है कि आपके साथ ऐसा हुआ।", ok: "ठीक है।", thanks: "धन्यवाद।" },
  kn: { sorry: "ನಿಮಗೆ ಹೀಗಾಗಿದ್ದಕ್ಕೆ ತುಂಬಾ ಬೇಸರವಾಗಿದೆ.", ok: "ಸರಿ.", thanks: "ಧನ್ಯವಾದಗಳು." },
};

/** "That's all" in Hindi / Hinglish / Kannada / English (longest first, so "bas itna hi" wins over "bas"). */
const FINISH_PHRASES = [
  "i don't know anything more", "i dont know anything more", "i don't know more", "i dont know more",
  "that's everything", "thats everything", "that is all", "that's all", "thats all", "that's it", "thats it",
  "nothing else", "nothing more", "no more", "done",
  "aur kuchh nahi", "aur kuch nahi", "kuch aur nahi", "bas itna hi", "bas itna", "bas yahi", "itna hi tha", "itna hi", "yahi tha", "bas", "bus",
  "और कुछ नहीं", "कुछ और नहीं", "बस इतना ही", "बस इतना", "बस यही", "इतना ही था", "इतना ही", "बस",
  "ಅಷ್ಟೇ ಸಾಕು", "ಬೇರೆ ಏನೂ ಇಲ್ಲ", "ಇನ್ನೇನೂ ಇಲ್ಲ", "ಮತ್ತೇನೂ ಇಲ್ಲ", "ಮುಗಿಯಿತು", "ಅಷ್ಟೇ", "ಇಷ್ಟೇ", "bere enu illa", "ashte", "ishte",
];
/** Allowed around a finish phrase, but never enough on their own ("no" alone can be a real answer). */
const FINISH_FILLERS = [
  "thank you", "thanks", "theek hai", "ji nahi", "nahin", "nahi", "nope", "no", "okay", "ok", "sir", "madam", "ji", "aur", "and",
  "ठीक है", "जी नहीं", "धन्यवाद", "नहीं", "नही", "और", "जी",
  "ಧನ್ಯವಾದಗಳು", "ಧನ್ಯವಾದ", "ಇಲ್ಲ", "ಸರಿ", "ಮತ್ತು", "illa", "sari",
];

/**
 * True when the whole message only says "that's all" (plus fillers such as no / okay / thanks):
 * "Nahi, bas itna hi, और कुछ नहीं।" and "ಇಲ್ಲ, ಅಷ್ಟೇ" finish; "no" or "bus stop ke paas" do not.
 */
export function wantsToFinish(text: string): boolean {
  let s = ` ${text.toLowerCase().replace(/[’`]/g, "'").replace(/[,.!?।॥;:"“”()\-–—\n]+/g, " ").replace(/\s+/g, " ").trim()} `;
  if (s.trim().split(" ").length > 12) return false; // a real answer, not a sign-off
  let found = false;
  for (const p of FINISH_PHRASES) {
    const needle = ` ${p} `;
    while (s.includes(needle)) {
      s = s.replace(needle, " ");
      found = true;
    }
  }
  if (!found) return false;
  for (const f of FINISH_FILLERS) {
    const needle = ` ${f} `;
    while (s.includes(needle)) s = s.replace(needle, " ");
  }
  return s.trim() === "";
}

export const FIXED: Record<"hi" | "kn", { done: string; danger: string; unclear: string; goAhead: string }> = {
  hi: {
    done: "मुझे ज़रूरी जानकारी मिल गई है। अब मैं आपकी शिकायत लिख रहा हूँ।",
    danger: "अगर आप अभी खतरे में हैं, तो तुरंत 112 पर कॉल करें। मैं आपकी शिकायत तैयार कर रहा हूँ।",
    unclear: "माफ़ कीजिए, मैं ठीक से सुन नहीं पाया। कृपया फिर से बोलिए।",
    goAhead: "आराम से बताइए, क्या हुआ था?",
  },
  kn: {
    done: "ನನಗೆ ಬೇಕಾದ ಮಾಹಿತಿ ಸಿಕ್ಕಿದೆ. ಈಗ ನಿಮ್ಮ ದೂರನ್ನು ಬರೆಯುತ್ತಿದ್ದೇನೆ.",
    danger: "ನೀವು ಈಗ ಅಪಾಯದಲ್ಲಿದ್ದರೆ, ತಕ್ಷಣ 112ಗೆ ಕರೆ ಮಾಡಿ. ನಾನು ನಿಮ್ಮ ದೂರನ್ನು ಸಿದ್ಧಪಡಿಸುತ್ತಿದ್ದೇನೆ.",
    unclear: "ಕ್ಷಮಿಸಿ, ನನಗೆ ಸರಿಯಾಗಿ ಕೇಳಿಸಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೊಮ್ಮೆ ಹೇಳಿ.",
    goAhead: "ನಿಧಾನವಾಗಿ ಹೇಳಿ, ಏನಾಯ್ತು?",
  },
};

/** Sounds people make before they start: um, uh, so, yeah, hello, okay, haan, ಹಾಂ, "oh what?"… */
const FILLER_WORDS = new Set([
  "um", "umm", "uh", "uhh", "uhm", "hmm", "hm", "ah", "oh", "er", "eh", "so", "yeah", "yes", "ya", "yep", "ok", "okay", "hello", "hi", "hey",
  "what", "well", "like", "right", "sure", "start", "haan", "han", "ha", "ji", "achha", "acha", "theek", "hai", "toh", "bas", "matlab",
  "हाँ", "हां", "जी", "अच्छा", "ठीक", "है", "हम्म", "तो", "हैलो", "ಹಾಂ", "ಹೌದು", "ಸರಿ", "ಓ", "ಏನು", "ಹಲೋ", "ಅದು",
]);

/** True when the message has no content at all, only filler words (at most 8 of them). */
export function isFillerOnly(text: string): boolean {
  // \p{M} keeps Indic vowel signs (the ाँ in हाँ, the ಾಂ in ಹಾಂ)
  const words = text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s]+/gu, " ").split(/\s+/).filter(Boolean);
  return words.length > 0 && words.length <= 8 && words.every((w) => FILLER_WORDS.has(w));
}

export async function createCase(lang: Lang): Promise<CaseRecord> {
  const now = Date.now();
  const c: CaseRecord = {
    id: newCaseId(),
    createdAt: now,
    updatedAt: now,
    lang,
    category: "other",
    urgency: "normal",
    slots: {},
    turns: [],
    questionsAsked: 0,
    interviewDone: false,
    status: "DRAFT",
    history: [{ status: "DRAFT", at: now }],
    telegramChats: [],
  };
  await saveCase(c);
  return c;
}

export async function mustGet(id: string) {
  const c = await getCase(id);
  if (!c) throw new Error(`Case ${id} not found`);
  return c;
}

export function mergeSlots(prev: CaseSlots, next: Partial<CaseSlots> | undefined): CaseSlots {
  if (!next) return prev;
  const out: CaseSlots = { ...prev };
  for (const [k, v] of Object.entries(next)) {
    if (v === undefined || v === null) continue;
    if (typeof v === "string" && !v.trim()) continue;
    if (Array.isArray(v) && v.length === 0) continue;
    if (typeof v === "object" && !Array.isArray(v) && Object.values(v).every((x) => !x)) continue;
    (out as Record<string, unknown>)[k] = v;
  }
  return out;
}

export interface TurnResult {
  caseId: string;
  userText: string;
  assistantText: string;
  audio: string[];
  done: boolean;
  urgency: Urgency;
  category: Category;
  provider?: string;
  slots?: CaseSlots;
  /** per-stage timings for the pipeline strip (ms) */
  timing?: { heard: number; understood: number; spoken: number };
}

/** One conversational turn: (audio | text) → transcript → LLM → spoken reply. */
export async function runTurn(caseId: string, input: { wav?: Uint8Array; text?: string }): Promise<TurnResult> {
  const c = await mustGet(caseId);
  const t0 = Date.now();
  const heard = input.wav ? await speechToText(input.wav, c.lang) : { text: (input.text ?? "").trim(), lang: null };
  const userText = heard.text;
  if (userText) {
    // language and code-mixing are detected from what was said (lib/language.ts), never picked
    c.lang = stickyLang(heard.lang ?? langFromText(userText, c.lang), c.lang, userText, c.turns.some((t) => t.role === "user"));
    c.mixed = isMixed(userText);
  }
  const tHeard = Date.now();
  if (!userText) {
    const msg = c.lang === "en" ? "Sorry, I couldn't hear that clearly. Please say it again." : FIXED[c.lang].unclear;
    return { caseId, userText: "", assistantText: msg, audio: await safeTts(msg, c.lang), done: false, urgency: c.urgency, category: c.category, slots: c.slots };
  }
  // With Sarvam: translate to English for the LLM (best Kannada quality).
  // Without Sarvam: the LLM reads the original language directly (saves a round trip).
  const useSarvam = sarvamAvailable() && c.lang !== "en";
  const userEn = useSarvam ? await translate(userText, c.lang, "en").catch(() => userText) : userText;
  c.turns.push({ role: "user", text: userText, text_en: userEn, at: Date.now() });

  const { data, provider } = await chatJSON<{
    slots: Partial<CaseSlots>;
    category: string;
    urgency: string;
    ack_en: string;
    next_question_en: string | null;
    ack_local?: string;
    next_question_local?: string | null;
    question_topic?: string | null;
    done: boolean;
  }>(interviewMessages(c, userEn));

  const slotsBefore = c.slots;
  c.slots = mergeSlots(c.slots, data.slots);
  c.category = asCategory(data.category, c.category);
  c.urgency = asUrgency(data.urgency);
  // a topic may be asked twice (the person may have answered something else the first time), never three times
  const asked = [...(c.askedTopics ?? [])];
  const timesAsked = (t?: string | null) => (t ? asked.filter((x) => x === t).length : 0);
  // asked twice already, or asked before and the slots already hold the answer (judged on the slots
  // as they were BEFORE this turn, so a topic the person only just answered is not counted)
  const qTopic = canonicalTopic(data.question_topic);
  const repeatTopic = timesAsked(qTopic) >= 2 || (timesAsked(qTopic) >= 1 && topicAnswered(qTopic, slotsBefore));
  const finishing = wantsToFinish(userText) || wantsToFinish(userEn);
  const done =
    finishing ||
    repeatTopic || // model ran out of new questions → stop instead of nagging
    Boolean(data.done) ||
    !data.next_question_en ||
    c.questionsAsked >= MAX_QUESTIONS ||
    c.urgency === "immediate_danger";

  // Acknowledgements are fixed, checked phrases (LLM sympathy lines in Kannada were unreliable).
  const first = c.questionsAsked === 0;
  const ack = ACK[c.lang][first ? "sorry" : "ok"];
  let replyEn: string;
  let reply: string;
  if (c.urgency === "immediate_danger") {
    replyEn = "If you are in danger right now, please call 112 immediately. I am preparing your complaint.";
    reply = c.lang === "en" ? replyEn : FIXED[c.lang].danger;
  } else if (done) {
    replyEn = `${ACK.en[first ? "sorry" : "thanks"]} I have what I need. I am now writing your complaint.`;
    reply = c.lang === "en" ? replyEn : `${ACK[c.lang][first ? "sorry" : "thanks"]} ${FIXED[c.lang].done}`;
  } else {
    replyEn = `${ACK.en[first ? "sorry" : "ok"]} ${data.next_question_en}`;
    c.questionsAsked += 1;
    if (qTopic) asked.push(qTopic);
    c.askedTopics = asked;
    if (c.lang === "en") reply = replyEn;
    // Kannada: natural spoken wording from the English question (same as the streamed turn)
    else if (c.lang === "kn" && KANNADA_VIA_ENGLISH) reply = `${ack} ${(await spokenKannada(data.next_question_en!)).text}`;
    else if (!useSarvam && data.next_question_local) reply = `${ack} ${data.next_question_local}`;
    else reply = `${ack} ${await localize(data.next_question_en!, c.lang)}`;
  }
  c.turns.push({ role: "assistant", text: reply, text_en: replyEn, at: Date.now() });
  c.interviewDone = done;
  await saveCase(c);
  const tUnderstood = Date.now();
  const audio = await safeTts(reply, speechLang(reply, c.lang));
  const timing = { heard: tHeard - t0, understood: tUnderstood - tHeard, spoken: Date.now() - tUnderstood };

  return { caseId, userText, assistantText: reply, audio, done, urgency: c.urgency, category: c.category, provider, slots: c.slots, timing };
}

async function localize(en: string, lang: Lang) {
  if (lang === "en") return en;
  try {
    return await translate(en, "en", lang);
  } catch {
    return en;
  }
}

export async function safeTts(text: string, lang: Lang): Promise<string[]> {
  try {
    return await textToSpeech(text, lang);
  } catch (e) {
    console.error("TTS failed", e);
    return [];
  }
}

const CITIES: [RegExp, string][] = [
  [/bengaluru|bangalore/i, "Bengaluru City"],
  [/hubballi|hubli|dharwad/i, "Hubballi-Dharwad"],
  [/mysuru|mysore/i, "Mysuru City"],
  [/belagavi|belgaum/i, "Belagavi"],
  [/mangaluru|mangalore/i, "Mangaluru City"],
  [/delhi/i, "New Delhi"],
  [/mumbai|bombay/i, "Mumbai"],
  [/pune/i, "Pune City"],
  [/hyderabad/i, "Hyderabad"],
  [/chennai/i, "Chennai"],
  [/kolkata/i, "Kolkata"],
  [/lucknow/i, "Lucknow"],
  [/patna/i, "Patna"],
  [/jaipur/i, "Jaipur"],
];

export function assignStation(location = ""): { station: string; district: string } {
  const district = CITIES.find(([re]) => re.test(location))?.[1] ?? "Demo District";
  // We don't guess a specific station name; the letter is addressed to the station with jurisdiction.
  const station = district === "Demo District" ? "Jurisdictional Police Station" : `Jurisdictional Police Station, ${district}`;
  return { station, district };
}

/** Devanagari, Bengali…Malayalam blocks: any Indian script (the English letter must contain none). */
const INDIC_SCRIPT = /[ऀ-෿]/;

/** Rewrite any non-English-script words in English spelling, changing nothing else. No call when clean. */
export async function englishOnly<T extends Record<string, string>>(fields: T): Promise<T> {
  if (!Object.values(fields).some((v) => INDIC_SCRIPT.test(v ?? ""))) return fields;
  try {
    const { data } = await chatJSON<T>(
      [
        {
          role: "system",
          content:
            'These fields are an English police complaint. Some words are written in Hindi (Devanagari) or Kannada script. Replace ONLY those words with their usual English spelling (place names as people write them in English, e.g. "गोपनकोपा" → "Gopankoppa"; other words translated into English). Change nothing else: same text, same line breaks. Return ONLY JSON with the same keys.',
        },
        { role: "user", content: JSON.stringify(fields) },
      ],
      { temperature: 0, maxTokens: 3000, prefer: "small" }
    );
    const out = { ...fields };
    for (const k of Object.keys(fields) as (keyof T)[]) if (typeof data[k] === "string" && data[k]) out[k] = data[k];
    return out;
  } catch (e) {
    console.warn("[draft] English-only fix failed:", (e as Error).message);
    return fields;
  }
}

export async function buildDraft(caseId: string): Promise<CaseRecord> {
  const c = await mustGet(caseId);
  const tDraft = Date.now();
  await markCaseStage(caseId, "draft", { status: "live", detail: "writing the complaint" });
  const text = [c.slots.incident_type, c.slots.narrative, ...c.turns.map((t) => t.text_en ?? "")].join(" ");
  const candidates = candidateSections(c.category, text);
  const { station } = assignStation(c.slots.location);
  const date = new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });

  const { data } = await chatJSON<{
    subject_en: string;
    body_en: string;
    summary_en: string;
    sections: { act: string; section: string; title: string; why: string }[];
  }>(draftMessages(c, candidates, { station, date }), { temperature: 0.2, maxTokens: 2500 });

  // The English letter must be in English letters only. Speech-to-text sometimes writes a place name in
  // Devanagari/Kannada ("गोपनकोपा"); if any slips through, have it written in English spelling.
  const englishFixed = await englishOnly({ subject: data.subject_en, body: data.body_en, summary: data.summary_en });
  data.subject_en = englishFixed.subject;
  data.body_en = englishFixed.body;
  data.summary_en = englishFixed.summary;

  // keep only sections that exist in our verified list
  const sections = (data.sections ?? [])
    .map((s) => {
      const known = isKnownSection(s.act, s.section);
      return known ? { act: known.act, section: known.section, title: known.title, why: s.why } : null;
    })
    .filter(Boolean) as Draft["sections"];

  const rights_en = [...RIGHTS_EN, RIGHTS_SCRIPT_EN];
  const draft: Draft = {
    subject_en: data.subject_en,
    body_en: data.body_en,
    summary_en: data.summary_en,
    sections,
    rights_en,
    generatedAt: Date.now(),
  };
  if (c.lang !== "en") {
    const local = await translateFields(
      { subject: draft.subject_en, body: draft.body_en, summary: draft.summary_en },
      "en",
      c.lang
    );
    // empty string = translation hit a rate limit; the review page retries via /api/draft/translate
    draft.subject_local = local.subject || undefined;
    draft.body_local = local.body || undefined;
    draft.summary_local = local.summary || undefined;
    draft.rights_local = RIGHTS_LOCAL[c.lang];
  }
  c.draft = draft;
  c.interviewDone = true;
  await saveCase(c);
  await markCaseStage(caseId, "draft", { status: "done", ms: Date.now() - tDraft, detail: `${sections.map((x) => x.act + " " + x.section).join(", ") || "no section"}${c.lang !== "en" ? " · bilingual" : ""}` });
  return c;
}

/** Fill in any local-language fields the draft step couldn't translate (rate limits). */
export async function ensureLocal(caseId: string): Promise<CaseRecord> {
  const c = await mustGet(caseId);
  const d = c.draft;
  if (!d || c.lang === "en") return c;
  const missing: Partial<Record<"subject" | "body" | "summary", string>> = {};
  if (!d.subject_local) missing.subject = d.subject_en;
  if (!d.body_local) missing.body = d.body_en;
  if (!d.summary_local) missing.summary = d.summary_en;
  if (!Object.keys(missing).length) return c;
  const local = await translateFields(missing as Record<string, string>, "en", c.lang);
  if (local.subject) d.subject_local = local.subject;
  if (local.body) d.body_local = local.body;
  if (local.summary) d.summary_local = local.summary;
  await saveCase(c);
  return c;
}

/** Spoken correction on the review screen → patch slots → redraft. */
export async function applyCorrection(caseId: string, input: { wav?: Uint8Array; text?: string }) {
  const c = await mustGet(caseId);
  const heard = input.wav ? await speechToText(input.wav, c.lang) : { text: (input.text ?? "").trim(), lang: null };
  const said = heard.text;
  if (!said) throw new Error("Could not hear the correction");
  // the correction may come in any language or mix; the model reads it directly and confirms the same way
  const style = { lang: heard.lang ?? langFromText(said, c.lang), mixed: isMixed(said) };
  const { data } = await chatJSON<{ slots: CaseSlots; category: string; ack_en: string; ack_local?: string }>(correctionMessages(c, said, style));
  c.slots = mergeSlots(c.slots, data.slots);
  c.category = asCategory(data.category, c.category);
  c.turns.push({ role: "user", text: said, at: Date.now() });
  await saveCase(c);
  const updated = await buildDraft(caseId);
  const ack = (style.lang === "en" ? data.ack_en : data.ack_local) || (await localize(data.ack_en || "Updated.", style.lang));
  const ackLang = speechLang(ack, style.lang);
  return { case: updated, said, ack, ackLang, audio: await safeTts(ack, ackLang) };
}

/** Placeholder signatures the letter writer uses when the name is not known yet. */
const NAME_PLACEHOLDER = /^(the )?complainant$|^शिकायतकर्ता$|^प्रार्थी$|^ದೂರುದಾರ(ರು)?$|^ಅರ್ಜಿದಾರ(ರು)?$/i;
const DATE_LINE = /^(date|तिथि|दिनांक|ದಿನಾಂಕ)\s*[:：]/i;

/**
 * Put the complainant's name into a letter written before the name was known (it is usually typed on
 * the review screen after the interview): the signature line above "Date:", and in English the
 * opening "I wish to report…". A corrected name replaces the earlier one.
 */
export function putNameInLetter(body: string | undefined, name: string, prevName?: string, english = false): string | undefined {
  if (!body || !name.trim()) return body;
  if (prevName && prevName !== name && body.includes(prevName)) return body.split(prevName).join(name);
  const hadName = body.includes(name); // checked before the signature is filled in
  const lines = body.split("\n");
  // the signature is the last non-empty line above "Date:" (there may be a blank line between)
  const dateAt = lines.findIndex((l) => DATE_LINE.test(l.trim()));
  let sig = dateAt - 1;
  while (sig > 0 && !lines[sig].trim()) sig--;
  if (dateAt > 0 && sig >= 0 && NAME_PLACEHOLDER.test(lines[sig].trim())) lines[sig] = name;
  let out = lines.join("\n");
  if (english && !hadName) out = out.replace(/\bI (wish|would like|am writing|want) to (report|file|lodge)\b/, `I, ${name}, $1 to $2`);
  return out;
}

export async function updateContact(caseId: string, contact: { name?: string; phone?: string; address?: string }) {
  const c = await mustGet(caseId);
  if (contact.name?.trim()) {
    const name = contact.name.trim().slice(0, 80);
    const prev = c.slots.complainant_name;
    c.slots.complainant_name = name;
    if (c.draft) {
      c.draft.body_en = putNameInLetter(c.draft.body_en, name, prev, true) ?? c.draft.body_en;
      c.draft.body_local = putNameInLetter(c.draft.body_local, name, prev);
    }
  }
  if (contact.phone) c.slots.complainant_phone = contact.phone.slice(0, 20);
  if (contact.address) c.slots.complainant_address = contact.address.slice(0, 200);
  await saveCase(c);
  return c;
}

function ackNo() {
  const d = new Date();
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  return `EFIR-${ymd}-${Math.floor(100000 + Math.random() * 900000)}`;
}

/** Simulated e-FIR portal intake. */
export async function fileToPortal(caseId: string) {
  const c = await mustGet(caseId);
  if (!c.draft) throw new Error("Draft not ready");
  if (c.portal) return c; // idempotent
  const { station, district } = assignStation(c.slots.location);
  c.portal = { ackNo: ackNo(), receivedAt: Date.now(), station, district };
  c.status = "SUBMITTED";
  c.history.push({ status: "SUBMITTED", at: Date.now(), note: `Received electronically via Bayaan API · forwarded to ${station}`, by: "e-FIR Portal" });
  await saveCase(c);
  await markCaseStage(caseId, "portal", { status: "done", detail: c.portal.ackNo });
  await notifyCase(c);
  await markCaseStage(caseId, "telegram", { status: c.telegramChats.length ? "done" : "pending", detail: c.telegramChats.length ? `${c.telegramChats.length} chat notified` : "not subscribed yet" });
  return c;
}

/** Officer actions on the simulated portal. */
export async function setStatus(caseId: string, status: CaseStatus, opts: { note?: string; io?: string; by?: string } = {}) {
  const c = await mustGet(caseId);
  if (!c.portal) throw new Error("Not filed on portal yet");
  c.status = status;
  if (status === "FIR_REGISTERED" && !c.portal.firNo) {
    c.portal.firNo = `${String(Math.floor(100 + Math.random() * 800)).padStart(4, "0")}/${new Date().getFullYear()}`;
  }
  if (opts.io) c.portal.io = opts.io;
  c.history.push({ status, at: Date.now(), note: opts.note, by: opts.by ?? "Station House Officer" });
  await saveCase(c);
  await notifyCase(c);
  return c;
}

export async function subscribeTelegram(caseId: string, chatId: number) {
  const c = await getCase(caseId);
  if (!c) return null;
  if (!c.telegramChats.includes(chatId)) c.telegramChats.push(chatId);
  await saveCase(c);
  return c;
}
