"use client";
/**
 * One audio session per page: a single AudioContext and a single microphone stream, opened on the
 * person's first tap and reused for every turn.
 *
 * Why: phone browsers (iOS Safari above all, often Chrome on Android) only let an AudioContext start
 * inside a tap. Bayaan starts listening again by itself after it speaks; that moment is not a tap, so a
 * fresh AudioContext created then stays suspended and the phone hears nothing until the person taps
 * the orb. Laptops are more lenient, which is why only phones needed the tap. Keeping one context
 * alive makes hands-free work the same everywhere. The mic itself is closed between turns: an open
 * mic puts phones in call mode, which plays Bayaan's voice at phone-call quality.
 */
let ctx: AudioContext | null = null;
let stream: MediaStream | null = null;
let pending: Promise<MediaStream> | null = null;

/** Create or wake the shared AudioContext. Call it synchronously inside a tap handler. */
export function audioContext(): AudioContext {
  if (!ctx || ctx.state === "closed") {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = new Ctx();
  }
  if (ctx.state !== "running") void ctx.resume().catch(() => {});
  return ctx;
}

/** Wait (briefly) for the context to run; outside a tap a phone may refuse, and we must not hang. */
export async function runningContext(): Promise<AudioContext> {
  const c = audioContext();
  if (c.state !== "running") await Promise.race([c.resume().catch(() => {}), new Promise((r) => setTimeout(r, 600))]);
  return c;
}

/** The microphone stream for one turn; the recorder releases it when the turn ends (see recorder.ts). */
export async function micStream(): Promise<MediaStream> {
  if (stream && stream.getAudioTracks().some((t) => t.readyState === "live")) return stream;
  if (!pending) {
    pending = navigator.mediaDevices
      .getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } })
      .then((s) => (stream = s))
      .finally(() => (pending = null));
  }
  return pending;
}

/** Turn the microphone off (leaving the page, or the interview is over). */
export function releaseMic() {
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
}
