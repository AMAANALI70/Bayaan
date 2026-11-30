"use client";
import { encodeWav, resample } from "../wav";
import { micStream, releaseMic, runningContext } from "./audioSession";

/**
 * Mic recorder that captures raw PCM, shows a live level, ends the turn after a
 * short pause, and — while the person is still talking — cuts the speech at
 * natural pauses into pieces that can be transcribed right away (onChunk).
 * stop() returns only the part not yet handed out, so the final transcription
 * after the person stops is short.
 */
export interface RecorderOptions {
  onLevel?: (level: number) => void;
  onAutoStop?: () => void;
  onChunk?: (wav: Blob, index: number) => void;
  silenceMs?: number; // end the turn after this much silence once speech started
  /**
   * Optional: the silence needed to end the turn, asked on every frame. Lets the caller wait
   * longer when the words so far sound unfinished ("Aadhaar card and…"). Falls back to silenceMs.
   */
  silenceFor?: (info: { speechMs: number }) => number;
  maxMs?: number;
  chunkMinMs?: number; // a piece is at least this long
  chunkPauseMs?: number; // …and is cut inside a pause at least this long
  /** a thinking pause this long cuts a piece even if it is short, so its words are known before the turn ends */
  quickChunkPauseMs?: number;
}

export class VoiceRecorder {
  private ctx?: AudioContext;
  private stream?: MediaStream;
  private node?: ScriptProcessorNode;
  private source?: MediaStreamAudioSourceNode;
  private pending: Float32Array[] = [];
  private pendingVoice = false;
  private chunkIndex = 0;
  private startedAt = 0;
  private lastVoiceAt = 0;
  private lastCutAt = 0;
  private firstVoiceAt = 0;
  private heardVoice = false;
  private stopped = false;
  /** ms from the last voiced frame to stop() — the end-of-speech wait */
  endWaitMs = 0;
  /** ms of speech (first to last voiced frame) */
  speechMs = 0;

  constructor(private opts: RecorderOptions = {}) {}

  async start() {
    // one shared mic stream and AudioContext for the whole page (see audioSession.ts): phones only let
    // an AudioContext start inside a tap, and later turns start listening by themselves
    this.stream = await micStream();
    this.ctx = await runningContext();
    this.source = this.ctx.createMediaStreamSource(this.stream);
    this.node = this.ctx.createScriptProcessor(2048, 1, 1);
    this.pending = [];
    this.pendingVoice = false;
    this.chunkIndex = 0;
    this.startedAt = performance.now();
    this.lastVoiceAt = this.startedAt;
    this.lastCutAt = this.startedAt;
    this.heardVoice = false;
    this.stopped = false;
    const silenceMs = this.opts.silenceMs ?? 1000;
    const maxMs = this.opts.maxMs ?? 90_000;
    const chunkMinMs = this.opts.chunkMinMs ?? 2500;
    const chunkPauseMs = this.opts.chunkPauseMs ?? 220;
    const quickChunkPauseMs = this.opts.quickChunkPauseMs ?? 600;
    let noise = 0.01;

    this.node.onaudioprocess = (e) => {
      if (this.stopped) return;
      const data = e.inputBuffer.getChannelData(0);
      this.pending.push(new Float32Array(data));
      let sum = 0;
      for (let i = 0; i < data.length; i++) sum += data[i] * data[i];
      const rms = Math.sqrt(sum / data.length);
      const now = performance.now();
      if (now - this.startedAt < 400) noise = Math.max(0.004, (noise + rms) / 2);
      const isVoice = rms > Math.max(0.015, noise * 2.5);
      if (isVoice) {
        if (!this.heardVoice) this.firstVoiceAt = now;
        this.heardVoice = true;
        this.pendingVoice = true;
        this.lastVoiceAt = now;
      }
      this.opts.onLevel?.(Math.min(1, rms * 12));

      const quietFor = now - this.lastVoiceAt;
      const needSilence = this.heardVoice && this.opts.silenceFor ? this.opts.silenceFor({ speechMs: this.lastVoiceAt - this.firstVoiceAt }) : silenceMs;

      // hand out a piece at a natural pause, so it is transcribed while the person keeps talking;
      // a longer thinking pause also cuts a short piece, so its last words are known in time
      if (
        this.opts.onChunk &&
        this.pendingVoice &&
        quietFor < needSilence &&
        ((now - this.lastCutAt > chunkMinMs && quietFor > chunkPauseMs) || quietFor > quickChunkPauseMs)
      ) {
        const wav = this.flush();
        if (wav) this.opts.onChunk(wav, this.chunkIndex++);
        this.lastCutAt = now;
      }

      if ((this.heardVoice && quietFor > needSilence) || now - this.startedAt > maxMs) {
        this.opts.onAutoStop?.();
      }
    };
    this.source.connect(this.node);
    this.node.connect(this.ctx.destination);
  }

  get hasVoice() {
    return this.heardVoice;
  }
  get chunks() {
    return this.chunkIndex;
  }

  private flush(): Blob | null {
    const rate = this.ctx?.sampleRate ?? 48000;
    const total = this.pending.reduce((n, c) => n + c.length, 0);
    const voiced = this.pendingVoice;
    const parts = this.pending;
    this.pending = [];
    this.pendingVoice = false;
    if (!voiced || total < rate * 0.3) return null;
    const merged = new Float32Array(total);
    let o = 0;
    for (const c of parts) {
      merged.set(c, o);
      o += c.length;
    }
    return new Blob([encodeWav(resample(merged, rate)) as BlobPart], { type: "audio/wav" });
  }

  /** Stop and return the part of the speech not handed out yet (null if it holds no voice). */
  async stop(): Promise<Blob | null> {
    if (this.stopped) return null;
    this.stopped = true;
    const now = performance.now();
    this.endWaitMs = this.heardVoice ? Math.round(now - this.lastVoiceAt) : 0;
    this.speechMs = this.heardVoice ? Math.round(this.lastVoiceAt - this.firstVoiceAt) : 0;
    if (this.node) this.node.onaudioprocess = null;
    this.node?.disconnect();
    this.source?.disconnect();
    // Turn the microphone off between turns. While a mic is open, Android (and iOS) switch the phone
    // into call mode and play Bayaan's voice at phone-call quality. The shared AudioContext stays
    // alive, which is what lets the next turn start listening without a tap.
    releaseMic();
    return this.flush();
  }
}
