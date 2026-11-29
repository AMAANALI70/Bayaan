import { LANGS, type Lang } from "./types";

/**
 * One place that decides "which language is this?" for the whole app.
 *
 *   speech-to-text  → reports a language code per piece (Sarvam auto-detect / Whisper)
 *   pickTurnLang()  → votes over the pieces, falls back to the script of the words
 *   isMixed()       → is the person code-mixing (Hinglish, Kannada + English)?
 *   speechLang()    → which voice should read a reply (follows the reply's own script)
 *
 * Supported: Hindi (hi), Kannada (kn), English (en). Anything else maps to the nearest of these.
 */

/** What was heard, and in which language (detected from the audio, never chosen by the user). */
export interface Heard {
  text: string;
  lang: Lang | null;
}

const DEVANAGARI = /[ऀ-ॿ]/g;
const KANNADA = /[ಀ-೿]/g;
const LATIN = /[A-Za-z]/g;

// common words that give away romanised Hindi / Kannada typed or transcribed in English letters
const HINGLISH = /\b(hai|hain|nahi|nahin|kya|kyun|mera|meri|mere|mujhe|kal|raat|aaj|gaya|gaye|gayi|aur|lekin|bahut|kuch|kaha|kahan|ladke|ladka|chheen|chori|paisa|paise|thana|bataiye|haan)\b/gi;
const KANGLISH = /\b(illa|beku|aytu|aaytu|hoytu|hogide|naanu|nanna|nange|neevu|nimma|banda|bandaga|mele|alla|eradu|ondu|mooru|chinna|beega|odedittu|kalavu|kaledu|maadi|helri|houdu|yenu|enu|ella)\b/gi;

const count = (text: string, re: RegExp) => text.match(re)?.length ?? 0;

/** Sarvam / BCP-47 style code ("kn-IN", "hi") or a Whisper name ("kannada") → our Lang. */
export function langFromCode(code?: string | null): Lang | null {
  if (!code) return null;
  const c = code.toLowerCase();
  if (c.startsWith("kn") || c.startsWith("kannada")) return "kn";
  if (c.startsWith("hi") || c.startsWith("hindi") || c.startsWith("ur") || c.startsWith("urdu")) return "hi";
  if (c.startsWith("en") || c.startsWith("english")) return "en";
  return null;
}

/** Best guess from the words alone (used for typed text and as a fallback). */
export function langFromText(text: string, fallback: Lang = "en"): Lang {
  const kn = count(text, KANNADA);
  const hi = count(text, DEVANAGARI);
  const latin = count(text, LATIN);
  const letters = kn + hi + latin;
  if (!letters) return fallback;
  if (kn / letters >= 0.15 && kn >= hi) return "kn";
  if (hi / letters >= 0.15) return "hi";
  // all in English letters: look for romanised Kannada / Hindi words
  const kw = count(text, KANGLISH);
  const hw = count(text, HINGLISH);
  if (kw >= 2 && kw >= hw) return "kn";
  if (hw >= 2) return "hi";
  return "en";
}

/** True when the person mixes an Indian language with English (in either script). */
export function isMixed(text: string): boolean {
  const indic = count(text, KANNADA) + count(text, DEVANAGARI);
  const englishWords = (text.match(/\b[A-Za-z]{3,}\b/g) ?? []).length;
  if (indic > 0) return englishWords >= 1;
  // romanised Hinglish / Kanglish typed in English letters
  return count(text, HINGLISH) + count(text, KANGLISH) >= 2;
}

/** Majority vote over the languages detected for each piece of speech; ties go to the text itself. */
export function pickTurnLang(detected: (Lang | null | undefined)[], text: string, fallback: Lang): Lang {
  const votes = new Map<Lang, number>();
  for (const l of detected) if (l) votes.set(l, (votes.get(l) ?? 0) + 1);
  const fromText = langFromText(text, fallback);
  if (!votes.size) return fromText;
  // an Indian language spoken with English words is still that language, even if one piece sounded English
  const ranked = [...votes.entries()].sort((a, b) => b[1] - a[1] || (a[0] === fromText ? -1 : b[0] === fromText ? 1 : 0));
  const top = ranked[0][0];
  if (top === "en" && fromText !== "en" && votes.has(fromText)) return fromText;
  return top;
}

/**
 * Keep the conversation's language when a short answer is mostly English words.
 * "Honda Activa, black colour, KA 25 EX 4471" inside a Kannada conversation is still Kannada;
 * a full English sentence (more than 8 words, no Indian script) is a real switch.
 */
export function stickyLang(candidate: Lang, previous: Lang, text: string, established: boolean): Lang {
  if (!established || candidate !== "en" || previous === "en") return candidate;
  const indic = count(text, KANNADA) + count(text, DEVANAGARI);
  const words = text.split(/\s+/).filter(Boolean).length;
  return indic > 0 || words <= 8 ? previous : candidate;
}

/**
 * Which voice should read this reply? The reply's own script decides, so a Kannada reply with
 * a few English words gets the Kannada voice, and an all-English reply gets the English voice.
 */
export function speechLang(text: string, turnLang: Lang): Lang {
  const kn = count(text, KANNADA);
  const hi = count(text, DEVANAGARI);
  if (kn || hi) return kn >= hi ? "kn" : "hi";
  // English letters only: romanised Hindi/Kannada still sounds best in that language's voice
  if (turnLang !== "en" && count(text, turnLang === "kn" ? KANGLISH : HINGLISH) >= 1) return turnLang;
  return "en";
}

/** "Kannada + English" style label for the UI and the pipeline dashboard. */
export function styleLabel(lang: Lang, mixed: boolean): string {
  return mixed && lang !== "en" ? `${LANGS[lang].label} + English` : LANGS[lang].label;
}

/** First guess before anyone has spoken: the browser's language (e.g. "kn-IN"), else English. */
export function langFromBrowser(locales: readonly string[] | undefined): Lang {
  for (const l of locales ?? []) {
    const m = langFromCode(l);
    if (m) return m;
  }
  return "en";
}
