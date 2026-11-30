"use client";
import { LANGS, type Lang } from "../types";
import { audioContext } from "./audioSession";

/**
 * Plays base64 WAV clips in sequence through ONE <audio> element that was
 * unlocked by a user tap (so replies arriving after a network round trip
 * aren't blocked on mobile). Falls back to the device's own speech voice.
 * onProgress(0..1) drives the karaoke ribbon.
 */
let el: HTMLAudioElement | null = null;
let cancelled = false;
let raf = 0;

const SILENT = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=";

export function unlockAudio() {
  if (typeof window === "undefined") return;
  // also wake the shared AudioContext the microphone uses, while we are still inside the tap
  audioContext();
  if (!el) el = new Audio();
  el.src = SILENT;
  el.play().catch(() => {});
  // warm up the voice list (Chrome loads it lazily)
  window.speechSynthesis?.getVoices();
}

export function stopAudio() {
  cancelled = true;
  cancelAnimationFrame(raf);
  if (el) {
    el.pause();
    el.removeAttribute("src");
  }
  if (typeof window !== "undefined") window.speechSynthesis?.cancel();
}

export async function playClips(
  clips: string[],
  fallbackText?: string,
  lang: Lang = "hi",
  onProgress?: (p: number) => void
): Promise<void> {
  cancelled = false;
  cancelAnimationFrame(raf);
  if (!clips.length) {
    if (fallbackText) await speakBrowser(fallbackText, lang, onProgress);
    onProgress?.(1);
    return;
  }
  if (!el) el = new Audio();
  const n = clips.length;
  for (let i = 0; i < n; i++) {
    if (cancelled) return;
    await new Promise<void>((resolve) => {
      const tick = () => {
        if (el && el.duration > 0) onProgress?.((i + el.currentTime / el.duration) / n);
        raf = requestAnimationFrame(tick);
      };
      el!.onended = () => {
        cancelAnimationFrame(raf);
        resolve();
      };
      el!.onerror = () => {
        cancelAnimationFrame(raf);
        resolve();
      };
      el!.src = `data:audio/wav;base64,${clips[i]}`;
      el!.play().then(tick, () => resolve());
    });
  }
  onProgress?.(1);
}

function pickVoice(lang: Lang): SpeechSynthesisVoice | null {
  const voices = window.speechSynthesis?.getVoices() ?? [];
  const code = LANGS[lang].sarvam.toLowerCase();
  const base = code.split("-")[0];
  return (
    voices.find((v) => v.lang.toLowerCase() === code) ??
    voices.find((v) => v.lang.toLowerCase().startsWith(base)) ??
    null
  );
}

/** Device text-to-speech. If the phone has no voice for the language, stay silent (text is on screen). */
function speakBrowser(text: string, lang: Lang, onProgress?: (p: number) => void): Promise<void> {
  return new Promise((resolve) => {
    const synth = window.speechSynthesis;
    if (!synth) return resolve();
    const voice = pickVoice(lang);
    if (!voice && lang !== "en") {
      // animate the ribbon at reading pace so the screen still "speaks"
      const ms = Math.min(9000, Math.max(1500, text.length * 55));
      const t0 = performance.now();
      const step = () => {
        if (cancelled) return resolve();
        const p = (performance.now() - t0) / ms;
        onProgress?.(Math.min(1, p));
        if (p < 1) raf = requestAnimationFrame(step);
        else resolve();
      };
      raf = requestAnimationFrame(step);
      return;
    }
    const u = new SpeechSynthesisUtterance(text);
    u.lang = LANGS[lang].sarvam;
    if (voice) u.voice = voice;
    u.rate = 0.95;
    u.onboundary = (e) => onProgress?.(Math.min(1, (e.charIndex + (e.charLength || 1)) / text.length));
    u.onend = () => resolve();
    u.onerror = () => resolve();
    synth.speak(u);
  });
}

/** Sequential playback: clips queued while something is playing wait their turn. */
let chain: Promise<void> = Promise.resolve();
let generation = 0;
export function enqueue(
  clips: string[],
  text: string,
  lang: Lang,
  hooks: { onStart?: () => void; onProgress?: (p: number) => void } = {}
): Promise<void> {
  const gen = generation;
  chain = chain.then(async () => {
    if (gen !== generation) return; // interrupted: drop what was queued
    hooks.onStart?.();
    await playClips(clips, text, lang, hooks.onProgress);
  });
  return chain;
}
/** Interrupt: stop what is playing and drop everything queued. */
export function resetQueue() {
  generation++;
  stopAudio();
  chain = Promise.resolve();
}
