import "server-only";
import { langFromCode, langFromText, type Heard } from "./language";
import type { Lang } from "./types";

const STT_MODEL = process.env.GROQ_STT_MODEL || "whisper-large-v3";

// Whisper takes a short prompt as vocabulary: Indian place names and terms it otherwise mishears.
// Devanagari and Kannada words nudge it to write those languages in their own script.
const VOCAB =
  "Hubballi, Dharwad, Bengaluru, Mysuru, Belagavi, Delhi, Mumbai, Patna. FIR, Zero FIR, BNSS, UPI, OTP, IMEI, Aadhaar, PhonePe, Google Pay, bus stand, railway station, thana. चोरी, शिकायत, पुलिस. ಕಳ್ಳತನ, ದೂರು, ಪೊಲೀಸ್.";

async function whisper(wav: Uint8Array, language?: Lang): Promise<{ text: string; language?: string }> {
  const key = process.env.GROQ_API_KEY;
  if (!key) throw new Error("GROQ_API_KEY missing");
  const form = new FormData();
  form.append("file", new Blob([wav as BlobPart], { type: "audio/wav" }), "audio.wav");
  form.append("model", STT_MODEL);
  if (language) form.append("language", language);
  form.append("response_format", "verbose_json"); // includes the detected language
  form.append("prompt", VOCAB);
  form.append("temperature", "0");
  const res = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}` },
    body: form,
    signal: AbortSignal.timeout(40_000),
  });
  if (!res.ok) throw new Error(`Groq STT ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  return { text: (data.text ?? "").trim(), language: data.language };
}

/** Groq Whisper speech-to-text (fallback when Sarvam is unavailable). Detects the language itself. */
export async function groqTranscribe(wav: Uint8Array, hint?: Lang): Promise<Heard> {
  const auto = await whisper(wav);
  const detected = langFromCode(auto.language);
  // Hindi is often labelled "urdu" (and written in Urdu script); anything outside our three
  // languages is re-run once in the closest supported language so the words come out readable.
  const needsRedo = !detected || /^ur/i.test(auto.language ?? "") || /[؀-ۿ]/.test(auto.text);
  if (!needsRedo) return { text: auto.text, lang: detected };
  const lang: Lang = detected ?? hint ?? "hi";
  const redo = await whisper(wav, lang).catch(() => auto);
  return { text: redo.text, lang: langFromText(redo.text, lang) };
}
