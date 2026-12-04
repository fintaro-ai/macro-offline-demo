/**
 * What the end-to-end test needs around audio: reading and writing 16-bit
 * PCM WAV files, joining clips into one recording with pauses, and counting
 * word errors against a reference text.
 */
import { writeFileSync } from 'node:fs';

export type Pcm = { samples: Int16Array; sampleRate: number };

/** Reads a mono 16-bit PCM WAV file. */
export function readWav(file: Uint8Array): Pcm {
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  let offset = 12;
  let sampleRate = 0;
  let channels = 1;
  while (offset + 8 <= view.byteLength) {
    const id = String.fromCharCode(
      view.getUint8(offset),
      view.getUint8(offset + 1),
      view.getUint8(offset + 2),
      view.getUint8(offset + 3)
    );
    const size = view.getUint32(offset + 4, true);
    if (id === 'fmt ') {
      const format = view.getUint16(offset + 8, true);
      channels = view.getUint16(offset + 10, true);
      sampleRate = view.getUint32(offset + 12, true);
      const bits = view.getUint16(offset + 22, true);
      if (format !== 1 || bits !== 16 || channels !== 1) {
        throw new Error('expected mono 16-bit PCM');
      }
    } else if (id === 'data') {
      const count = Math.floor(
        Math.min(size, view.byteLength - offset - 8) / 2
      );
      const samples = new Int16Array(count);
      for (let index = 0; index < count; index++) {
        samples[index] = view.getInt16(offset + 8 + index * 2, true);
      }
      return { samples, sampleRate };
    }
    offset += 8 + size + (size % 2);
  }
  throw new Error('no data chunk');
}

export function wavBytes(samples: Int16Array, sampleRate: number): Uint8Array {
  const bytes = new Uint8Array(44 + samples.length * 2);
  const view = new DataView(bytes.buffer);
  const text = (offset: number, value: string) => {
    for (let index = 0; index < value.length; index++) {
      view.setUint8(offset + index, value.charCodeAt(index));
    }
  };
  text(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  text(8, 'WAVE');
  text(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, 'data');
  view.setUint32(40, samples.length * 2, true);
  for (let index = 0; index < samples.length; index++) {
    view.setInt16(44 + index * 2, samples[index] ?? 0, true);
  }
  return bytes;
}

export function writeWav(
  path: string,
  samples: Int16Array,
  sampleRate: number
): void {
  writeFileSync(path, wavBytes(samples, sampleRate));
}

/** Clips one after another, with silence before, between and after. */
export function joinClips(
  clips: Pcm[],
  gaps: { leadSeconds: number; pauseSeconds: number; tailSeconds: number }
): Pcm {
  const sampleRate = clips[0]?.sampleRate ?? 16_000;
  if (clips.some((clip) => clip.sampleRate !== sampleRate)) {
    throw new Error('clips differ in sample rate');
  }
  const silence = (seconds: number) => Math.round(seconds * sampleRate);
  const total =
    silence(gaps.leadSeconds) +
    clips.reduce((sum, clip) => sum + clip.samples.length, 0) +
    silence(gaps.pauseSeconds) * Math.max(0, clips.length - 1) +
    silence(gaps.tailSeconds);
  const samples = new Int16Array(total);
  let offset = silence(gaps.leadSeconds);
  for (const [index, clip] of clips.entries()) {
    if (index > 0) offset += silence(gaps.pauseSeconds);
    samples.set(clip.samples, offset);
    offset += clip.samples.length;
  }
  return { samples, sampleRate };
}

/** Words for comparison: lower case, no punctuation, ß as ss. */
export function comparisonWords(text: string): string[] {
  return text
    .normalize('NFC')
    .toLowerCase()
    .replaceAll('ß', 'ss')
    .replace(/['’]/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

/** Word-level edit distance of `heard` from `reference`. */
export function wordErrors(
  reference: string,
  heard: string
): { errors: number; words: number } {
  const left = comparisonWords(reference);
  const right = comparisonWords(heard);
  let previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let row = 1; row <= left.length; row++) {
    const current = [row];
    for (let column = 1; column <= right.length; column++) {
      const substitution =
        (previous[column - 1] ?? 0) +
        (left[row - 1] === right[column - 1] ? 0 : 1);
      current[column] = Math.min(
        (previous[column] ?? 0) + 1,
        (current[column - 1] ?? 0) + 1,
        substitution
      );
    }
    previous = current;
  }
  return {
    errors: previous[right.length] ?? 0,
    words: Math.max(1, left.length),
  };
}
