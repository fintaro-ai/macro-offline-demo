/**
 * Decides which stretch of audio the speech model reads next, and what the
 * visitor sees of the results. The model reads one stretch at a time and a
 * pass cannot be interrupted, so:
 *
 * - while someone speaks, each pass reads the utterance so far; its text goes
 *   through the stabiliser and is shown as a partial. With a fast engine
 *   (WebGPU: a pass takes a fraction of a second) the next pass starts as
 *   soon as the last one returns and there is new speech. With a slow one
 *   (WebAssembly on one core: seconds) passes are spent where they count:
 *   when the speaker pauses, or after a long stretch of new speech;
 * - when the utterance ends, a pass that already read all of its speech (it
 *   usually started during the closing pause) is the final text at once.
 *   Otherwise one more pass reads the whole utterance;
 * - finished utterances are read before a new one's partials, so finals
 *   arrive in the order they were spoken.
 *
 * Pure: it talks to the workers and the listeners through `SchedulerEffects`
 * and is driven by the page (`voice-input.ts`) and by tests.
 */
import { TARGET_SAMPLE_RATE } from './resample';
import {
  cleanTranscript,
  createStabilizer,
  hasRunawayRepetition,
  type Stabilizer,
} from './stabilize';
import type {
  SpokenLanguage,
  VoiceFinal,
  VoiceLanguage,
  VoicePartial,
} from './types';

export type SchedulerEffects = {
  /** Asks the listening worker for the current utterance's audio. */
  requestSnapshot(request: number): void;
  /** Sends a stretch of audio to the decoding worker. */
  decode(job: number, audio: Float32Array, language: VoiceLanguage): void;
  partial(partial: VoicePartial): void;
  final(final: VoiceFinal): void;
  now(): number;
};

export type SchedulerOptions = {
  /** Speech needed before the first pass; less reads as noise. */
  minFirstMs: number;
  /** New speech needed before another pass. */
  minNewMs: number;
  /** A pass missing less speech than this still counts as having read it all. */
  completeToleranceMs: number;
  /** In `auto`, a pass over this much speech fixes the utterance's language. */
  lockLanguageMs: number;
  /** How long a pass is expected to take before one was measured. */
  expectedPassMs: number;
  /** An engine whose passes take at most this long reads continuously. */
  fastPassMs: number;
  /** A slow engine reads when the speaker has been silent this long… */
  pauseMs: number;
  /** …or after this much new speech, or this many pass lengths of it. */
  slowNewMs: number;
  slowNewPasses: number;
};

export const DEFAULT_SCHEDULER_OPTIONS: SchedulerOptions = {
  minFirstMs: 450,
  minNewMs: 250,
  completeToleranceMs: 120,
  lockLanguageMs: 1500,
  expectedPassMs: 3000,
  fastPassMs: 1200,
  pauseMs: 160,
  slowNewMs: 3000,
  slowNewPasses: 1.5,
};

export type Snapshot = {
  request: number;
  /** 0 when nobody is speaking. */
  utterance: number;
  audio: Float32Array;
  speechSamples: number;
};

export type SpeechEnd = {
  utterance: number;
  audio: Float32Array;
  speechSamples: number;
  /** The pause that ended the utterance, already over when this arrives. */
  silenceMs: number;
};

export type PassResult = {
  job: number;
  text: string;
  language: SpokenLanguage;
  /** How long the pass took. */
  decodeMs: number;
};

type Pass = { speechSamples: number; text: string; language: SpokenLanguage };

type Utterance = {
  id: number;
  stabilizer: Stabilizer;
  lastPass?: Pass;
  language?: SpokenLanguage;
  /** Set once the utterance ended. */
  ended?: {
    audio: Float32Array;
    audioMs: number;
    speechSamples: number;
    at: number;
    silenceMs: number;
  };
};

type Job = {
  id: number;
  utterance: Utterance;
  speechSamples: number;
  /** A pass over the complete utterance: its text is the final one. */
  final: boolean;
};

export type Scheduler = {
  speechStart(utterance: number): void;
  snapshot(snapshot: Snapshot): void;
  speechEnd(end: SpeechEnd): void;
  result(result: PassResult): void;
  jobFailed(job: number): void;
  /** Call a few times a second while listening; starts whatever is due. */
  tick(): void;
  setLanguage(language: VoiceLanguage): void;
  /** How long a pass is expected to take, until passes were measured. */
  expectPassMs(ms: number): void;
  /** Nothing in flight and nothing waiting. */
  idle(): boolean;
  /** Forgets everything; results of passes in flight are ignored. */
  reset(): void;
};

const toSamples = (ms: number) => Math.round((ms / 1000) * TARGET_SAMPLE_RATE);
const toMs = (samples: number) =>
  Math.round((samples / TARGET_SAMPLE_RATE) * 1000);

export function createScheduler(
  effects: SchedulerEffects,
  language: VoiceLanguage = 'auto',
  overrides: Partial<SchedulerOptions> = {}
): Scheduler {
  const options = { ...DEFAULT_SCHEDULER_OPTIONS, ...overrides };
  let requested = language;
  let active: Utterance | undefined;
  let waiting: Utterance[] = [];
  let job: Job | undefined;
  let jobs = 0;
  let requests = 0;
  /** The snapshot request not answered yet. */
  let pendingRequest: number | undefined;
  /** A running average of how long passes take. */
  let passMs = options.expectedPassMs;

  /** Whether the utterance so far is worth a pass now. */
  const due = (utterance: Utterance, snapshot: Snapshot): boolean => {
    const read = utterance.lastPass?.speechSamples ?? 0;
    if (read === 0 && snapshot.speechSamples < toSamples(options.minFirstMs)) {
      return false;
    }
    const fresh = snapshot.speechSamples - read;
    if (fresh < toSamples(options.minNewMs)) return false;
    if (passMs <= options.fastPassMs) return true;
    const silence = snapshot.audio.length - snapshot.speechSamples;
    if (silence >= toSamples(options.pauseMs)) return true;
    return (
      fresh >=
      toSamples(Math.max(options.slowNewMs, passMs * options.slowNewPasses))
    );
  };

  const languageFor = (utterance: Utterance): VoiceLanguage =>
    requested === 'auto' ? (utterance.language ?? 'auto') : requested;

  const start = (
    utterance: Utterance,
    audio: Float32Array,
    speechSamples: number,
    final: boolean
  ) => {
    jobs += 1;
    job = { id: jobs, utterance, speechSamples, final };
    effects.decode(jobs, audio, languageFor(utterance));
  };

  const emitFinal = (utterance: Utterance, pass: Pass) => {
    const ended = utterance.ended;
    if (!ended) return;
    const text = pass.text;
    if (!text) {
      // Noise that read as nothing: take back whatever partial was shown.
      effects.partial({
        utterance: utterance.id,
        stable: '',
        unstable: '',
        text: '',
        language: pass.language,
      });
      return;
    }
    effects.final({
      utterance: utterance.id,
      text,
      language: pass.language,
      audioMs: ended.audioMs,
      latencyMs: Math.round(effects.now() - ended.at + ended.silenceMs),
    });
  };

  const covers = (pass: { speechSamples: number }, speechSamples: number) =>
    pass.speechSamples >=
    speechSamples - toSamples(options.completeToleranceMs);

  const pump = () => {
    if (job) return;
    const next = waiting[0];
    if (next?.ended) {
      start(next, next.ended.audio, next.ended.speechSamples, true);
      return;
    }
    if (active && pendingRequest === undefined) {
      requests += 1;
      pendingRequest = requests;
      effects.requestSnapshot(requests);
    }
  };

  return {
    speechStart(id) {
      active = { id, stabilizer: createStabilizer() };
      pump();
    },

    snapshot(snapshot) {
      if (snapshot.request !== pendingRequest) return;
      pendingRequest = undefined;
      if (job || !active || snapshot.utterance !== active.id) return;
      if (due(active, snapshot)) {
        start(active, snapshot.audio, snapshot.speechSamples, false);
      }
    },

    speechEnd(end) {
      const utterance: Utterance =
        active?.id === end.utterance
          ? active
          : { id: end.utterance, stabilizer: createStabilizer() };
      if (active?.id === end.utterance) active = undefined;
      utterance.ended = {
        audio: end.audio,
        // The audio's buffer moves to the decoder with its pass.
        audioMs: toMs(end.audio.length),
        speechSamples: end.speechSamples,
        at: effects.now(),
        silenceMs: end.silenceMs,
      };
      // Finals keep their order: only an utterance with none waiting before
      // it may take a shortcut.
      if (waiting.length === 0) {
        if (
          utterance.lastPass &&
          covers(utterance.lastPass, end.speechSamples)
        ) {
          emitFinal(utterance, utterance.lastPass);
          return;
        }
        if (job?.utterance === utterance && covers(job, end.speechSamples)) {
          job.final = true;
          return;
        }
      }
      waiting.push(utterance);
      pump();
    },

    result(result) {
      if (!job || job.id !== result.job) return;
      const done = job;
      job = undefined;
      passMs = passMs * 0.5 + result.decodeMs * 0.5;
      const utterance = done.utterance;
      const text = cleanTranscript(result.text);
      const pass: Pass = {
        speechSamples: done.speechSamples,
        text,
        language: result.language,
      };
      if (
        requested === 'auto' &&
        !utterance.language &&
        done.speechSamples >= toSamples(options.lockLanguageMs)
      ) {
        utterance.language = result.language;
      }

      if (done.final) {
        waiting = waiting.filter((entry) => entry !== utterance);
        emitFinal(utterance, pass);
      } else if (!hasRunawayRepetition(text)) {
        // Also shown when the utterance ended meanwhile and its final pass
        // is still to come: on a slow engine this is the first text there is.
        utterance.lastPass = pass;
        const shown = utterance.stabilizer.update(text);
        effects.partial({
          utterance: utterance.id,
          ...shown,
          language: result.language,
        });
      }
      pump();
    },

    jobFailed(id) {
      if (!job || job.id !== id) return;
      const done = job;
      job = undefined;
      // A final that cannot be read is dropped rather than retried forever.
      if (done.final) {
        waiting = waiting.filter((entry) => entry !== done.utterance);
      }
      pump();
    },

    tick: pump,

    setLanguage(next) {
      requested = next;
    },

    expectPassMs(ms) {
      passMs = ms;
    },

    idle: () => !job && waiting.length === 0 && !active,

    reset() {
      active = undefined;
      waiting = [];
      job = undefined;
      pendingRequest = undefined;
    },
  };
}
