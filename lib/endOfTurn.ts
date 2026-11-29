/**
 * How long to wait in silence before the person's turn ends.
 *
 * A fixed 1 s cut people off when they paused to think ("Aadhaar card and… cash"), which then made
 * Bayaan ask for the rest. Waiting longer on every turn would slow every reply, so the wait depends
 * on what has been heard so far:
 *   - the last words sound unfinished (and / aur / ಮತ್ತೆ / uh …)  → wait longer
 *   - very little has been said yet                              → wait a bit longer
 *   - the last piece is still being transcribed                  → wait a bit longer
 *   - otherwise (a finished sentence)                            → reply quickly
 */
export const WAIT = { finished: 1200, short: 1700, unknown: 1700, unfinished: 2600 } as const;

/** Words a sentence does not end on: connectors, fillers, articles (English, Hinglish, Hindi, Kannada). */
const OPEN_ENDINGS = new Set([
  // English
  "and", "or", "but", "so", "because", "like", "um", "umm", "uh", "uhh", "hmm", "er", "the", "a", "an", "to", "with", "of",
  "then", "also", "my", "his", "her", "their", "was", "is", "were", "that", "which", "who", "when", "where", "if",
  // Hinglish (romanised)
  "aur", "ya", "par", "lekin", "ki", "ke", "ka", "toh", "phir", "matlab", "jaise", "kyunki", "bhi", "mera", "meri", "mere", "woh", "vo",
  // Hindi
  "और", "या", "पर", "लेकिन", "कि", "के", "का", "की", "तो", "फिर", "मतलब", "जैसे", "क्योंकि", "भी", "मेरा", "मेरी", "मेरे", "वो",
  // Kannada (+ romanised)
  "ಮತ್ತೆ", "ಮತ್ತು", "ಆಮೇಲೆ", "ಅಥವಾ", "ಆದರೆ", "ಆದ್ರೆ", "ಅಂದ್ರೆ", "ಅಂತ", "ಹಾಗೆ", "ಮತ್ತೇ", "ನನ್ನ", "matte", "amele", "athava", "adre", "andre",
]);

/** True when the words so far stop on a connector / filler, a comma or "…" — the person is likely mid-sentence. */
export function soundsUnfinished(text: string): boolean {
  const t = text.trim();
  if (!t) return false;
  if (/(,|…|\.\.\.|-|–)\s*$/.test(t)) return true;
  // speech-to-text often adds a full stop even after "and" ("Aadhaar card and."), so ignore end punctuation
  const words = t.replace(/[.!?।॥"'”)\]]+\s*$/u, "").toLowerCase().split(/\s+/);
  return OPEN_ENDINGS.has(words[words.length - 1] ?? "");
}

/** Silence (ms) needed before the turn ends. */
export function silenceNeeded(heardSoFar: string, opts: { speechMs: number; pieceInFlight: boolean }): number {
  if (soundsUnfinished(heardSoFar)) return WAIT.unfinished;
  if (opts.pieceInFlight) return WAIT.unknown;
  if (opts.speechMs < 1500) return WAIT.short;
  return WAIT.finished;
}
