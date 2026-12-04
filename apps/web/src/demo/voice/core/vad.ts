/**
 * Voice activity detection, in two parts: something that scores each 32 ms
 * frame with a speech probability (the Silero model in the worker, or the
 * energy detector below when its file is missing), and the segmenter, which
 * turns those scores into utterances: where speech starts (with a little
 * audio from before, so the first consonant is not cut), where it ends (after
 * a pause), and where an utterance that never pauses is cut.
 */
import { TARGET_SAMPLE_RATE } from './resample';

/** Silero reads 512 samples (32 ms at 16 kHz) at a time. */
export const VAD_FRAME_SAMPLES = 512;
export const VAD_FRAME_MS = (VAD_FRAME_SAMPLES / TARGET_SAMPLE_RATE) * 1000;

export type SegmenterOptions = {
  /** A frame at or above this probability counts as speech. */
  speechThreshold: number;
  /** A frame below this counts as silence; between the two nothing changes. */
  silenceThreshold: number;
  /** Speech this long confirms an utterance (shorter bursts are clicks). */
  minSpeechMs: number;
  /** A pause this long ends the utterance. */
  endSilenceMs: number;
  /** Audio kept from before the first speech frame. */
  preRollMs: number;
  /** An utterance is cut at its next short pause after this long… */
  softMaxMs: number;
  /** …and unconditionally after this long (the model reads at most 30 s). */
  hardMaxMs: number;
  /** A pause this long is enough to cut an utterance past `softMaxMs`. */
  softCutSilenceMs: number;
};

export const DEFAULT_SEGMENTER_OPTIONS: SegmenterOptions = {
  speechThreshold: 0.5,
  silenceThreshold: 0.35,
  minSpeechMs: 96,
  endSilenceMs: 576,
  preRollMs: 320,
  softMaxMs: 14_000,
  hardMaxMs: 26_000,
  softCutSilenceMs: 160,
};

export type SegmenterEvent =
  /** An utterance began `preRollFrames + speechFrames` frames ago. */
  | { type: 'start'; framesBack: number }
  /**
   * The utterance ended; its last `trailingSilenceFrames` frames are the
   * pause. `cut`: it was too long, and the next utterance starts right away.
   */
  | { type: 'end'; trailingSilenceFrames: number; cut: boolean }
  /** A burst too short to be speech; forget it. */
  | { type: 'discard' };

export type Segmenter = {
  /** Scores of consecutive frames in, the events they cause out. */
  push(probability: number): SegmenterEvent[];
  /** Ends an utterance in progress (the microphone closed). */
  flush(): SegmenterEvent[];
  speaking(): boolean;
  reset(): void;
};

const frames = (ms: number) => Math.max(1, Math.round(ms / VAD_FRAME_MS));

export function createSegmenter(
  overrides: Partial<SegmenterOptions> = {}
): Segmenter {
  const options = { ...DEFAULT_SEGMENTER_OPTIONS, ...overrides };
  const minSpeechFrames = frames(options.minSpeechMs);
  const endSilenceFrames = frames(options.endSilenceMs);
  const preRollFrames = frames(options.preRollMs);
  const softMaxFrames = frames(options.softMaxMs);
  const hardMaxFrames = frames(options.hardMaxMs);
  const softCutFrames = frames(options.softCutSilenceMs);

  /** `tentative`: speech frames seen, not yet enough to count. */
  let phase: 'idle' | 'tentative' | 'speaking' = 'idle';
  let speechFrames = 0;
  let silenceFrames = 0;
  let utteranceFrames = 0;

  const toIdle = () => {
    phase = 'idle';
    speechFrames = 0;
    silenceFrames = 0;
    utteranceFrames = 0;
  };

  return {
    push(probability) {
      const isSpeech = probability >= options.speechThreshold;
      const isSilence = probability < options.silenceThreshold;

      if (phase === 'idle') {
        if (!isSpeech) return [];
        phase = 'tentative';
        speechFrames = 1;
        silenceFrames = 0;
        utteranceFrames = 1;
        if (speechFrames < minSpeechFrames) return [];
        phase = 'speaking';
        return [{ type: 'start', framesBack: preRollFrames + utteranceFrames }];
      }

      utteranceFrames += 1;
      if (isSpeech) {
        speechFrames += 1;
        silenceFrames = 0;
      } else if (isSilence) {
        silenceFrames += 1;
      }

      if (phase === 'tentative') {
        if (speechFrames >= minSpeechFrames) {
          phase = 'speaking';
          return [
            { type: 'start', framesBack: preRollFrames + utteranceFrames },
          ];
        }
        // A burst followed by as much silence was a click or a breath.
        if (silenceFrames >= minSpeechFrames) {
          toIdle();
          return [{ type: 'discard' }];
        }
        return [];
      }

      if (silenceFrames >= endSilenceFrames) {
        const trailing = silenceFrames;
        toIdle();
        return [{ type: 'end', trailingSilenceFrames: trailing, cut: false }];
      }
      const pastSoft =
        utteranceFrames >= softMaxFrames && silenceFrames >= softCutFrames;
      if (pastSoft || utteranceFrames >= hardMaxFrames) {
        const trailing = silenceFrames;
        // The speaker carries on: the next utterance starts with this frame.
        phase = 'speaking';
        speechFrames = minSpeechFrames;
        silenceFrames = 0;
        utteranceFrames = 0;
        return [
          { type: 'end', trailingSilenceFrames: trailing, cut: true },
          { type: 'start', framesBack: 0 },
        ];
      }
      return [];
    },
    flush() {
      const wasSpeaking = phase === 'speaking';
      const wasTentative = phase === 'tentative';
      const trailing = silenceFrames;
      toIdle();
      if (wasSpeaking) {
        return [{ type: 'end', trailingSilenceFrames: trailing, cut: false }];
      }
      return wasTentative ? [{ type: 'discard' }] : [];
    },
    speaking: () => phase === 'speaking',
    reset: toIdle,
  };
}

/** Root mean square of a frame, 0..1 for full-scale audio. */
export function rms(frame: Float32Array): number {
  let sum = 0;
  for (let index = 0; index < frame.length; index++) {
    const sample = frame[index] ?? 0;
    sum += sample * sample;
  }
  return frame.length ? Math.sqrt(sum / frame.length) : 0;
}

const toDecibel = (value: number) => 20 * Math.log10(Math.max(value, 1e-7));

/**
 * A meter reading for the waveform: -60 dBFS and below is 0, -12 dBFS and
 * above is 1 (ordinary speech lands around 0.5 to 0.8).
 */
export function levelFromRms(value: number): number {
  const level = (toDecibel(value) + 60) / 48;
  return Math.min(1, Math.max(0, level));
}

export type FrameScorer = {
  /** The probability that `frame` is speech, 0..1. */
  score(frame: Float32Array): number;
  reset(): void;
};

/**
 * The fallback detector: how far a frame's energy rises above a noise floor
 * that follows the quietest recent frames. 6 dB above the floor scores 0,
 * 18 dB scores 1. Worse than Silero with music or keyboard noise, but it
 * needs no model file.
 */
export function createEnergyScorer(): FrameScorer {
  /** dBFS; starts low enough that a quiet room is found within a second. */
  let floor = -50;
  let primed = false;
  return {
    score(frame) {
      const level = toDecibel(rms(frame));
      if (!primed) {
        floor = Math.min(-35, level);
        primed = true;
      } else if (level < floor) {
        // Falls quickly to a quieter room…
        floor += (level - floor) * 0.5;
      } else {
        // …and rises slowly (about 1.5 dB a second), so speech does not lift it.
        floor += Math.min(level - floor, 0.05);
      }
      // Never call digital silence a floor of its own: -75 dBFS at least.
      const reference = Math.max(floor, -75);
      return Math.min(1, Math.max(0, (level - reference - 6) / 12));
    },
    reset() {
      floor = -50;
      primed = false;
    },
  };
}
