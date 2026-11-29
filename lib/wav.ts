/**
 * Minimal PCM WAV helpers (shared by browser + server).
 * Browser: encode Float32 samples → 16-bit mono WAV at 16 kHz.
 * Server: split a WAV into N-second chunks for the speech-to-text API limit.
 */

export const TARGET_RATE = 16000;

function writeString(view: DataView, offset: number, s: string) {
  for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
}

export function encodeWav(samples: Float32Array, sampleRate = TARGET_RATE): Uint8Array {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  writeString(view, 0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  writeString(view, 8, "WAVE");
  writeString(view, 12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(view, 36, "data");
  view.setUint32(40, samples.length * 2, true);
  let o = 44;
  for (let i = 0; i < samples.length; i++, o += 2) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Uint8Array(buffer);
}

/** Split a 16-bit mono PCM WAV (as produced by encodeWav) into ≤maxSeconds chunks. */
export function splitWav(wav: Uint8Array, maxSeconds: number): Uint8Array[] {
  const view = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);
  if (wav.byteLength < 44) return [wav];
  const sampleRate = view.getUint32(24, true);
  // locate "data" chunk (robust to extra chunks)
  let offset = 12;
  let dataStart = 44;
  let dataLen = wav.byteLength - 44;
  while (offset + 8 <= wav.byteLength) {
    const id = String.fromCharCode(...wav.slice(offset, offset + 4));
    const size = view.getUint32(offset + 4, true);
    if (id === "data") {
      dataStart = offset + 8;
      dataLen = Math.min(size, wav.byteLength - dataStart);
      break;
    }
    offset += 8 + size;
  }
  const bytesPerChunk = maxSeconds * sampleRate * 2;
  if (dataLen <= bytesPerChunk) return [wav];
  const pcm = wav.slice(dataStart, dataStart + dataLen);
  const chunks: Uint8Array[] = [];
  for (let i = 0; i < pcm.length; i += bytesPerChunk) {
    const part = pcm.slice(i, i + bytesPerChunk);
    const samples = new Float32Array(part.length / 2);
    const pv = new DataView(part.buffer, part.byteOffset, part.byteLength);
    for (let j = 0; j < samples.length; j++) samples[j] = pv.getInt16(j * 2, true) / 0x8000;
    chunks.push(encodeWav(samples, sampleRate));
  }
  return chunks;
}

/** Linear-interpolation resample to 16 kHz (browser side). */
export function resample(input: Float32Array, fromRate: number, toRate = TARGET_RATE): Float32Array {
  if (fromRate === toRate) return input;
  const ratio = fromRate / toRate;
  const out = new Float32Array(Math.floor(input.length / ratio));
  for (let i = 0; i < out.length; i++) {
    const pos = i * ratio;
    const i0 = Math.floor(pos);
    const i1 = Math.min(i0 + 1, input.length - 1);
    const t = pos - i0;
    out[i] = input[i0] * (1 - t) + input[i1] * t;
  }
  return out;
}
