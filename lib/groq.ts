import "server-only";
import type { Lang } from "./types";

const STT_MODEL = process.env.GROQ_STT_MODEL || "whisper-large-v3";

/** Groq Whisper speech-to-text (fallback when Sarvam is unavailable). */
export async function groqTranscribe(wav: Uint8Array, lang: Lang): Promise<string> {
  const key = process.env.GROQ_API_KEY;
  if (!key) throw new Error("GROQ_API_KEY missing");
  const form = new FormData();
  form.append("file", new Blob([wav as BlobPart], { type: "audio/wav" }), "audio.wav");
  form.append("model", STT_MODEL);
  form.append("language", lang);
  form.append("response_format", "json");
  // Whisper takes a short prompt as vocabulary: Indian place names and terms it otherwise mishears
  form.append(
    "prompt",
    "Hubballi, Dharwad, Bengaluru, Mysuru, Belagavi, Mangaluru, Kalaburagi, Delhi, Mumbai, Patna, Lucknow. FIR, Zero FIR, BNSS, UPI, OTP, IMEI, Aadhaar, PhonePe, Paytm, Google Pay, auto-rickshaw, bus stand, railway station, thana."
  );
  form.append("temperature", "0");
  const res = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}` },
    body: form,
    signal: AbortSignal.timeout(40_000),
  });
  if (!res.ok) throw new Error(`Groq STT ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  return (data.text ?? "").trim();
}
