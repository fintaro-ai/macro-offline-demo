/**
 * The audio of the utterance being spoken: frames are appended as they
 * arrive, a ring of the latest frames provides the lead-in when the
 * segmenter reports a start that began some frames ago, and `snapshot()`
 * hands the decoder everything so far.
 */
import { TARGET_SAMPLE_RATE } from './resample';
import { VAD_FRAME_SAMPLES } from './vad';

/** Frames kept while nobody speaks: one second covers any lead-in asked for. */
const RING_FRAMES = 32;
/** Silence left at the end of a finished utterance; the model likes a little. */
const KEEP_TRAILING_FRAMES = 6;

export type UtteranceBuffer = {
  /** Every frame goes here, speech or not. */
  push(frame: Float32Array): void;
  /** Starts an utterance that began `framesBack` frames ago. */
  begin(framesBack: number): void;
  active(): boolean;
  /** Samples of the utterance so far. */
  length(): number;
  /** A copy of the utterance so far. */
  snapshot(): Float32Array;
  /** Ends the utterance and returns it, without most of its closing pause. */
  finish(trailingSilenceFrames: number): Float32Array;
  discard(): void;
  reset(): void;
};

export function createUtteranceBuffer(
  frameSamples = VAD_FRAME_SAMPLES
): UtteranceBuffer {
  let ring: Float32Array[] = [];
  let chunks: Float32Array[] | undefined;
  let samples = 0;

  const join = (parts: Float32Array[], total: number) => {
    const out = new Float32Array(total);
    let offset = 0;
    for (const part of parts) {
      if (offset >= total) break;
      const piece =
        offset + part.length > total ? part.subarray(0, total - offset) : part;
      out.set(piece, offset);
      offset += piece.length;
    }
    return out;
  };

  return {
    push(frame) {
      if (chunks) {
        chunks.push(frame);
        samples += frame.length;
        return;
      }
      ring.push(frame);
      if (ring.length > RING_FRAMES) ring.shift();
    },
    begin(framesBack) {
      const lead = framesBack > 0 ? ring.slice(-framesBack) : [];
      chunks = lead;
      samples = lead.reduce((sum, frame) => sum + frame.length, 0);
      ring = [];
    },
    active: () => chunks !== undefined,
    length: () => samples,
    snapshot: () => join(chunks ?? [], samples),
    finish(trailingSilenceFrames) {
      const drop =
        Math.max(0, trailingSilenceFrames - KEEP_TRAILING_FRAMES) *
        frameSamples;
      const audio = join(chunks ?? [], Math.max(0, samples - drop));
      chunks = undefined;
      samples = 0;
      return audio;
    },
    discard() {
      chunks = undefined;
      samples = 0;
    },
    reset() {
      ring = [];
      chunks = undefined;
      samples = 0;
    },
  };
}

export const samplesToMs = (samples: number) =>
  Math.round((samples / TARGET_SAMPLE_RATE) * 1000);
