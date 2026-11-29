import "server-only";
import { LANGS, type Lang } from "./types";
import { splitWav } from "./wav";
import { groqTranscribe } from "./groq";
import { langFromCode, pickTurnLang, type Heard } from "./language";
import { chatJSON } from "./llm";
import { reportSarvamFailure, sarvamAvailable } from "./sarvamStatus";

/**
 * Speech + language layer (Sarvam is the only provider called from this file, plus its fallbacks).
 *   STT:       Sarvam saaras:v4, auto-detect + code-mix   → fallback Groq Whisper (lib/groq.ts)
 *   Translate: Sarvam translate                            → fallback LLM translation (lib/llm.ts)
 *   TTS:       Sarvam bulbul:v4-flash (v3 "kavya" backup)  → fallback [] (the phone's built-in voice)
 * Which language a piece of text is in is decided in lib/language.ts, nowhere else.
 */

const BASE = "https://api.sarvam.ai";
const STT_MODEL = process.env.SARVAM_STT_MODEL || "saaras:v4";
const TRANSLATE_MODEL = process.env.SARVAM_TRANSLATE_MODEL || "sarvam-translate:v1";
const TTS_MODEL = process.env.SARVAM_TTS_MODEL || "bulbul:v4-flash";
const STT_CHUNK_SECONDS = 25; // sync STT endpoint is limited to 30 s per request

async function sarvamFetch(path: string, init: RequestInit): Promise<Response> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { "api-subscription-key": process.env.SARVAM_API_KEY!, ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(40_000),
  });
  if (!res.ok) {
    const body = await res.text();
    reportSarvamFailure(res.status, body);
    throw new Error(`Sarvam ${path} ${res.status}: ${body.slice(0, 300)}`);
  }
  return res;
}

// ---------------- Speech to text ----------------
export type { Heard };

/**
 * language_code "unknown" = Sarvam detects Hindi / Kannada / English by itself.
 * mode "codemix" = mixed speech stays mixed: "ನಾವು … lock break ಆಗಿತ್ತು", "कल रात station के बाहर".
 */
async function sarvamSttOne(wav: Uint8Array): Promise<Heard> {
  const form = new FormData();
  form.append("file", new Blob([wav as BlobPart], { type: "audio/wav" }), "audio.wav");
  form.append("model", STT_MODEL);
  if (STT_MODEL.startsWith("saaras")) form.append("mode", "codemix");
  form.append("language_code", "unknown");
  const res = await sarvamFetch("/speech-to-text", { method: "POST", body: form });
  const data = await res.json();
  return { text: (data.transcript ?? "").trim(), lang: langFromCode(data.language_code) };
}

/** Transcribe a 16 kHz mono PCM WAV of any length. `hint` is only used if Whisper has to guess. */
export async function speechToText(wav: Uint8Array, hint?: Lang): Promise<Heard> {
  if (sarvamAvailable()) {
    try {
      const chunks = splitWav(wav, STT_CHUNK_SECONDS);
      const parts = await Promise.all(chunks.map((c) => sarvamSttOne(c)));
      const text = parts.map((p) => p.text).filter(Boolean).join(" ").trim();
      return { text, lang: pickTurnLang(parts.map((p) => p.lang), text, hint ?? "en") };
    } catch (e) {
      console.warn("[stt] Sarvam failed, using Groq Whisper:", (e as Error).message);
    }
  }
  return groqTranscribe(wav, hint);
}

// ---------------- Translation ----------------
function chunkText(text: string, max: number): string[] {
  if (text.length <= max) return [text];
  const out: string[] = [];
  let cur = "";
  for (const piece of text.split(/(?<=[.!?।\n])\s*/)) {
    if ((cur + " " + piece).length > max && cur) {
      out.push(cur.trim());
      cur = piece;
    } else cur = cur ? cur + " " + piece : piece;
  }
  if (cur.trim()) out.push(cur.trim());
  return out.flatMap((s) => (s.length <= max ? [s] : s.match(new RegExp(`[\\s\\S]{1,${max}}`, "g")) ?? []));
}

async function sarvamTranslateOne(text: string, from: Lang, to: Lang): Promise<string> {
  const res = await sarvamFetch("/translate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      input: text,
      source_language_code: LANGS[from].sarvam,
      target_language_code: LANGS[to].sarvam,
      model: TRANSLATE_MODEL,
      mode: "formal",
    }),
  });
  const data = await res.json();
  return (data.translated_text ?? "").trim();
}

async function sarvamTranslate(text: string, from: Lang, to: Lang): Promise<string> {
  const paragraphs = text.split(/\n{2,}/);
  const out: string[] = [];
  for (const para of paragraphs) {
    const lines = para.split("\n");
    const tl = await Promise.all(
      lines.map(async (line) => {
        if (!line.trim()) return line;
        const pieces = chunkText(line, 1800);
        return (await Promise.all(pieces.map((p) => sarvamTranslateOne(p, from, to)))).join(" ");
      })
    );
    out.push(tl.join("\n"));
  }
  return out.join("\n\n");
}

const LANG_NAME: Record<Lang, string> = { hi: "Hindi (Devanagari script)", en: "English", kn: "Kannada (Kannada script)" };

async function llmTranslate(text: string, from: Lang, to: Lang): Promise<string> {
  const { data } = await chatJSON<{ text: string }>(
    [
      {
        role: "system",
        content: `You are a professional translator for Indian legal and public-service text. Translate from ${LANG_NAME[from]} to ${LANG_NAME[to]}.
Use simple, natural, everyday ${LANG_NAME[to]} that a common person understands (formal but not archaic). Keep names, numbers, dates, amounts, phone numbers, IMEI/transaction IDs, and law references like "BNSS", "BNS", "Section 173", "FIR", "112", "1930" unchanged. Preserve line breaks exactly. If the gender of the complainant or the officer is not stated, use gender-neutral / respectful plural forms (never assume female or male).
Return ONLY JSON: {"text": "<translation>"}`,
      },
      { role: "user", content: text },
    ],
    { temperature: 0.1, maxTokens: 4000, prefer: "small" }
  );
  return (data.text ?? "").trim();
}

// ---------------- Spoken Kannada questions ----------------
const KN_CHAT_MODEL = process.env.SARVAM_KN_MODEL || "sarvam-105b-conversations";
const KN_SYSTEM = `You turn one English question into the same question in everyday spoken Kannada, the way a kind person in Bengaluru talks to someone who just reported a crime.
Rules:
- Keep EXACTLY the same meaning. Do not add, drop or change anything (no extra questions, no names, no greetings).
- Spoken style (ಹಾಕಿದ್ರು, ನೋಡಿದ್ರಾ, ಹತ್ರ, ಗೊತ್ತಾ), correct Kannada grammar and spelling, respectful (ನೀವು / ನಿಮ್ಮ).
- Keep common English words in English letters the way people say them: phone, bike, colour, CCTV, value, model, IMEI, name, time, cash, cards, police, helmet.
- Kannada words in Kannada script. Numbers as digits.
Output only the Kannada question, one line.`;

/**
 * The interview model writes the next question in simple English; this turns it into natural spoken
 * Kannada (+ everyday English words). General LLMs write stiff or ungrammatical Kannada
 * ("ಧರಿಸಿದ್ದ್ರು", "ನೀವು ಯಾವಾ CCTV footage ಇದಿತೇ?"); Sarvam's conversational model is built for it.
 * ~0.3 s. Falls back to Sarvam translate, then to the English question.
 */
export async function spokenKannada(questionEn: string): Promise<{ text: string; via: string }> {
  if (sarvamAvailable()) {
    try {
      const res = await fetch(`${BASE}/v1/chat/completions`, {
        method: "POST",
        headers: { "api-subscription-key": process.env.SARVAM_API_KEY!, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: KN_CHAT_MODEL,
          temperature: 0.1,
          max_tokens: 200,
          messages: [
            { role: "system", content: KN_SYSTEM },
            { role: "user", content: questionEn },
          ],
        }),
        signal: AbortSignal.timeout(2_500),
      });
      if (!res.ok) {
        const body = await res.text();
        reportSarvamFailure(res.status, body);
        throw new Error(`${res.status} ${body.slice(0, 200)}`);
      }
      const data = (await res.json()) as { choices?: { message?: { content?: string | null } }[] };
      const text = (data.choices?.[0]?.message?.content ?? "").replace(/<think>[\s\S]*?<\/think>/g, "").split("\n").map((l) => l.trim()).find(Boolean) ?? "";
      if (inScript(text, "kn")) return { text, via: KN_CHAT_MODEL };
      throw new Error("reply not in Kannada script");
    } catch (e) {
      console.warn("[kannada] rewrite failed, using translate:", (e as Error).message);
    }
  }
  try {
    const text = await translate(questionEn, "en", "kn");
    if (text && inScript(text, "kn")) return { text, via: "translate" };
  } catch {
    /* fall through */
  }
  return { text: questionEn, via: "english" };
}

/** Translate text, preserving line breaks. No-op when from === to. */
export async function translate(text: string, from: Lang, to: Lang): Promise<string> {
  if (!text.trim() || from === to) return text;
  if (sarvamAvailable()) {
    try {
      return await sarvamTranslate(text, from, to);
    } catch (e) {
      console.warn("[translate] Sarvam failed, using LLM:", (e as Error).message);
    }
  }
  return llmTranslate(text, from, to);
}

/** Translate several fields at once (one LLM call in fallback mode, to respect rate limits). */
export async function translateFields<K extends string>(
  fields: Record<K, string>,
  from: Lang,
  to: Lang
): Promise<Record<K, string>> {
  const keys = Object.keys(fields) as K[];
  if (from === to) return fields;
  if (sarvamAvailable()) {
    try {
      const vals = await Promise.all(keys.map((k) => sarvamTranslate(fields[k], from, to)));
      return Object.fromEntries(keys.map((k, i) => [k, vals[i]])) as Record<K, string>;
    } catch (e) {
      console.warn("[translate] Sarvam failed, using LLM:", (e as Error).message);
    }
  }
  const { data } = await chatJSON<Record<K, string>>(
    [
      {
        role: "system",
        content: `You are a professional translator for Indian legal and public-service text. Translate every value of the JSON object from ${LANG_NAME[from]} to ${LANG_NAME[to]}.
Use simple, natural ${LANG_NAME[to]} a common person understands (formal, not archaic). Keep names, numbers, dates, amounts, phone numbers, IMEI/transaction IDs and law references ("BNSS", "BNS", "Section 173", "FIR", "SHO") unchanged. Preserve every line break ("\\n") exactly.
Return ONLY a JSON object with the same keys.`,
      },
      { role: "user", content: JSON.stringify(fields) },
    ],
    { temperature: 0.1, maxTokens: 6000, prefer: "small" }
  ).catch(() => ({ data: {} as Record<K, string> }));
  const out = {} as Record<K, string>;
  await Promise.all(
    keys.map(async (k) => {
      const v = typeof data[k] === "string" ? data[k].trim() : "";
      if (v && inScript(v, to)) out[k] = v;
      else {
        // model skipped / echoed English → translate this field alone
        try {
          const t = await llmTranslate(fields[k], from, to);
          out[k] = inScript(t, to) ? t : "";
        } catch {
          out[k] = ""; // caller retries later
        }
      }
    })
  );
  return out;
}

/** Does the text actually contain the target script? */
export function inScript(text: string, lang: Lang) {
  if (lang === "en") return true;
  const re = lang === "hi" ? /[ऀ-ॿ]/g : /[ಀ-೿]/g;
  const letters = text.replace(/[\s\d\W_]/g, "").length || 1;
  return (text.match(re)?.length ?? 0) / letters > 0.3;
}

// ---------------- Text to speech ----------------
/** → base64 WAV clips (play in order). Empty array = let the browser speak it. */
/** Dvara's conversational voices on bulbul:v4-flash; bulbul:v3 'kavya' as the fallback. */
const VOICE: Record<Lang, string> = {
  hi: process.env.SARVAM_VOICE_HI || "ishita_enhi_customer",
  kn: process.env.SARVAM_VOICE_KN || "chaitra_kn_conversation",
  en: process.env.SARVAM_VOICE_EN || "ishita_en_customer",
};

async function ttsOnce(text: string, lang: Lang, model: string, speaker: string): Promise<string[]> {
  const res = await sarvamFetch("/text-to-speech", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      text,
      target_language_code: LANGS[lang].sarvam,
      speaker,
      model,
      pace: 1.05,
      speech_sample_rate: 22050,
    }),
  });
  const data = await res.json();
  return (data.audios as string[]) ?? [];
}

/** → base64 WAV clips (play in order). Empty array = let the browser speak it. */
export async function textToSpeech(text: string, lang: Lang): Promise<string[]> {
  if (!sarvamAvailable()) return [];
  const pieces = chunkText(text, 1000);
  const results = await Promise.all(
    pieces.map(async (piece) => {
      try {
        return await ttsOnce(piece, lang, TTS_MODEL, VOICE[lang]);
      } catch {
        return await ttsOnce(piece, lang, "bulbul:v3", "kavya");
      }
    })
  );
  return results.flat();
}

/** Cache for fixed phrases (acknowledgements, greetings): voiced once, then instant. */
const ttsCache = new Map<string, Promise<string[]>>();
export function cachedTts(text: string, lang: Lang): Promise<string[]> {
  const key = lang + "|" + text;
  let p = ttsCache.get(key);
  if (!p) {
    p = textToSpeech(text, lang).catch(() => []);
    p.then((a) => !a.length && ttsCache.delete(key));
    ttsCache.set(key, p);
  }
  return p;
}
