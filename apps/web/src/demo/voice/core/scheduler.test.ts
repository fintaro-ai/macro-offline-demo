import { describe, expect, it } from 'vitest';
import {
  createScheduler,
  type Scheduler,
  type SchedulerOptions,
} from './scheduler';
import type { VoiceFinal, VoiceLanguage, VoicePartial } from './types';

const RATE = 16_000;
const seconds = (value: number) => Math.round(value * RATE);
const audio = (value: number) => new Float32Array(seconds(value));

/** A scheduler with its effects recorded and a clock the test moves. */
function harness(
  language: VoiceLanguage = 'auto',
  options: Partial<SchedulerOptions> = {}
) {
  const requests: number[] = [];
  const jobs: { job: number; seconds: number; language: VoiceLanguage }[] = [];
  const partials: VoicePartial[] = [];
  const finals: VoiceFinal[] = [];
  let clock = 0;
  const scheduler: Scheduler = createScheduler(
    {
      requestSnapshot: (request) => requests.push(request),
      decode: (job, samples, jobLanguage) =>
        jobs.push({
          job,
          seconds: samples.length / RATE,
          language: jobLanguage,
        }),
      partial: (partial) => partials.push(partial),
      final: (final) => finals.push(final),
      now: () => clock,
    },
    language,
    options
  );
  return {
    scheduler,
    requests,
    jobs,
    partials,
    finals,
    advance(ms: number) {
      clock += ms;
    },
    /** Answers the pending snapshot request with `total` seconds of audio. */
    answer(utterance: number, total: number, speech = total) {
      scheduler.snapshot({
        request: requests.at(-1) ?? 0,
        utterance,
        audio: audio(total),
        speechSamples: seconds(speech),
      });
    },
    result(text: string, spoken: 'de' | 'en' = 'de', decodeMs = 300) {
      scheduler.result({
        job: jobs.at(-1)?.job ?? 0,
        text,
        language: spoken,
        decodeMs,
      });
    },
  };
}

describe('scheduler with a fast engine', () => {
  const fast = { expectedPassMs: 300 };

  it('reads the growing utterance and shows stable partials', () => {
    const h = harness('de', fast);
    h.scheduler.speechStart(1);
    expect(h.requests).toEqual([1]);
    // Too little speech for a first pass.
    h.answer(1, 0.3);
    expect(h.jobs).toHaveLength(0);
    h.scheduler.tick();
    h.answer(1, 1);
    expect(h.jobs).toEqual([{ job: 1, seconds: 1, language: 'de' }]);
    // Nothing else starts while a pass runs.
    h.scheduler.tick();
    expect(h.requests).toHaveLength(2);
    h.result('Bitte fasse');
    expect(h.partials.at(-1)).toMatchObject({
      utterance: 1,
      stable: '',
      unstable: 'Bitte fasse',
    });
    // The result asks for the next snapshot at once.
    expect(h.requests).toHaveLength(3);
    h.answer(1, 1.1);
    expect(h.jobs).toHaveLength(1);
    h.scheduler.tick();
    h.answer(1, 2);
    h.result('Bitte fasse die Nachrichten');
    expect(h.partials.at(-1)).toMatchObject({
      stable: 'Bitte fasse',
      unstable: 'die Nachrichten',
      text: 'Bitte fasse die Nachrichten',
    });
  });

  it('makes the pass that read all the speech the final, without another', () => {
    const h = harness('de', fast);
    h.scheduler.speechStart(1);
    h.answer(1, 2.3, 2);
    h.result('Zeig mir die offenen Aufgaben');
    h.advance(400);
    h.scheduler.speechEnd({
      utterance: 1,
      audio: audio(2.2),
      speechSamples: seconds(2),
      silenceMs: 576,
    });
    expect(h.jobs).toHaveLength(1);
    expect(h.finals).toEqual([
      {
        utterance: 1,
        text: 'Zeig mir die offenen Aufgaben',
        language: 'de',
        audioMs: 2200,
        latencyMs: 576,
      },
    ]);
    expect(h.scheduler.idle()).toBe(true);
  });

  it('promotes the pass in flight when it already holds all the speech', () => {
    const h = harness('en', fast);
    h.scheduler.speechStart(1);
    h.answer(1, 3.2, 3);
    h.scheduler.speechEnd({
      utterance: 1,
      audio: audio(3.4),
      speechSamples: seconds(3),
      silenceMs: 576,
    });
    expect(h.scheduler.idle()).toBe(false);
    h.advance(250);
    h.result('Open the pipeline.', 'en');
    expect(h.jobs).toHaveLength(1);
    expect(h.finals).toHaveLength(1);
    expect(h.finals[0]).toMatchObject({
      text: 'Open the pipeline.',
      latencyMs: 826,
    });
    expect(h.partials).toHaveLength(0);
  });

  it('reads the whole utterance once more when the last pass missed speech', () => {
    const h = harness('de', fast);
    h.scheduler.speechStart(1);
    h.answer(1, 1);
    h.scheduler.speechEnd({
      utterance: 1,
      audio: audio(4),
      speechSamples: seconds(3.6),
      silenceMs: 576,
    });
    h.result('Guten');
    // The stale pass is shown meanwhile; the final pass starts with all the audio.
    expect(h.partials.at(-1)).toMatchObject({ utterance: 1, text: 'Guten' });
    expect(h.jobs.at(-1)).toMatchObject({ job: 2, seconds: 4 });
    h.result('Guten Morgen zusammen');
    expect(h.finals.map((final) => final.text)).toEqual([
      'Guten Morgen zusammen',
    ]);
  });

  it('keeps finals in spoken order when the next utterance has begun', () => {
    const h = harness('de', fast);
    h.scheduler.speechStart(1);
    h.answer(1, 1);
    h.scheduler.speechEnd({
      utterance: 1,
      audio: audio(2),
      speechSamples: seconds(1.8),
      silenceMs: 576,
    });
    h.scheduler.speechStart(2);
    h.result('erster');
    expect(h.jobs.at(-1)).toMatchObject({ job: 2, seconds: 2 });
    h.scheduler.speechEnd({
      utterance: 2,
      audio: audio(1.5),
      speechSamples: seconds(1.4),
      silenceMs: 576,
    });
    h.result('erster Satz');
    expect(h.jobs.at(-1)).toMatchObject({ job: 3, seconds: 1.5 });
    h.result('zweiter Satz');
    expect(h.finals.map((final) => [final.utterance, final.text])).toEqual([
      [1, 'erster Satz'],
      [2, 'zweiter Satz'],
    ]);
    expect(h.scheduler.idle()).toBe(true);
  });
});

describe('scheduler with a slow engine', () => {
  it('waits for a pause or a long stretch instead of reading all the time', () => {
    const h = harness('de', { expectedPassMs: 4000 });
    h.scheduler.speechStart(1);
    h.answer(1, 1);
    h.scheduler.tick();
    h.answer(1, 2);
    expect(h.jobs).toHaveLength(0);
    // The speaker pauses for 200 ms: now a pass pays off.
    h.scheduler.tick();
    h.answer(1, 2.5, 2.3);
    expect(h.jobs).toHaveLength(1);
    h.result('Die Besprechung', 'de', 4000);
    // No pause, little new speech: wait.
    h.answer(1, 5, 5);
    expect(h.jobs).toHaveLength(1);
    // Six seconds of new speech without a pause: read anyway.
    h.scheduler.tick();
    h.answer(1, 8.4, 8.4);
    expect(h.jobs).toHaveLength(2);
  });

  it('turns continuous once the engine proves fast', () => {
    const h = harness('de', { expectedPassMs: 4000 });
    h.scheduler.speechStart(1);
    h.answer(1, 3.2, 3);
    h.result('eins zwei', 'de', 200);
    // One quick pass halves the estimate (4000 → 2100): still slow.
    h.answer(1, 3.6, 3.6);
    expect(h.jobs).toHaveLength(1);
    h.scheduler.expectPassMs(300);
    h.scheduler.tick();
    h.answer(1, 3.6, 3.6);
    expect(h.jobs).toHaveLength(2);
  });
});

describe('scheduler details', () => {
  it('fixes the language of an utterance once a pass heard enough of it', () => {
    const h = harness('auto', { expectedPassMs: 300 });
    h.scheduler.speechStart(1);
    h.answer(1, 0.6);
    expect(h.jobs.at(-1)?.language).toBe('auto');
    h.result('Hello', 'en');
    h.answer(1, 2);
    expect(h.jobs.at(-1)?.language).toBe('auto');
    h.result('Hallo zusammen', 'de');
    h.answer(1, 3);
    expect(h.jobs.at(-1)?.language).toBe('de');
    // The next utterance decides again.
    h.result('Hallo zusammen, wie');
    h.scheduler.speechEnd({
      utterance: 1,
      audio: audio(3),
      speechSamples: seconds(3),
      silenceMs: 576,
    });
    h.scheduler.speechStart(2);
    h.scheduler.tick();
    h.answer(2, 1);
    expect(h.jobs.at(-1)?.language).toBe('auto');
  });

  it('takes back the partial of an utterance that turns out to be noise', () => {
    const h = harness('de', { expectedPassMs: 300 });
    h.scheduler.speechStart(1);
    h.answer(1, 1);
    h.result('Hm');
    h.scheduler.speechEnd({
      utterance: 1,
      audio: audio(2),
      speechSamples: seconds(1.9),
      silenceMs: 576,
    });
    h.result('[Musik]');
    expect(h.finals).toHaveLength(0);
    expect(h.partials.at(-1)).toMatchObject({ utterance: 1, text: '' });
  });

  it('does not show a pass that repeats itself, and drops a failed final', () => {
    const h = harness('de', { expectedPassMs: 300 });
    h.scheduler.speechStart(1);
    h.answer(1, 1);
    h.result('ja ja ja ja ja ja ja ja');
    expect(h.partials).toHaveLength(0);
    h.scheduler.speechEnd({
      utterance: 1,
      audio: audio(3),
      speechSamples: seconds(3),
      silenceMs: 576,
    });
    h.scheduler.jobFailed(h.jobs.at(-1)?.job ?? 0);
    expect(h.finals).toHaveLength(0);
    expect(h.scheduler.idle()).toBe(true);
  });

  it('ignores results that arrive after a reset', () => {
    const h = harness('de', { expectedPassMs: 300 });
    h.scheduler.speechStart(1);
    h.answer(1, 1);
    h.scheduler.reset();
    h.result('zu spät');
    expect(h.partials).toHaveLength(0);
    expect(h.scheduler.idle()).toBe(true);
  });
});
