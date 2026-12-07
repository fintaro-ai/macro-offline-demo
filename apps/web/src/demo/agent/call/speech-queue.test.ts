/**
 * The agent's lines in a call: said in order, held for their reading time
 * without a voice, the oldest waiting ones skipped, everything stopped on
 * hang-up.
 *
 *   bunx vitest run --project demo src/demo/agent/call
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSpeechQueue, type SpeechQueueOptions } from './speech-queue';

type Pending = { text: string; finish: (heard: boolean) => void };

function harness(overrides: Partial<SpeechQueueOptions> = {}) {
  const spoken: Pending[] = [];
  const ring: boolean[] = [];
  const stopSpeaking = vi.fn(() => {
    for (const line of spoken.splice(0)) line.finish(false);
  });
  const queue = createSpeechQueue({
    speak: (text) =>
      new Promise<boolean>((finish) => spoken.push({ text, finish })),
    stopSpeaking,
    holdMs: () => 1000,
    onSpeaking: (on) => ring.push(on),
    ...overrides,
  });
  return { queue, spoken, ring, stopSpeaking };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('the speech queue', () => {
  it('says lines one after another and lights the ring for each', async () => {
    const { queue, spoken, ring } = harness();
    const first = queue.say('Guten Tag.');
    const second = queue.say('Hier ist Home.');
    await vi.advanceTimersByTimeAsync(0);
    expect(spoken.map((line) => line.text)).toEqual(['Guten Tag.']);
    expect(queue.waiting()).toBe(1);

    spoken.shift()!.finish(true);
    await first;
    await vi.advanceTimersByTimeAsync(0);
    expect(spoken.map((line) => line.text)).toEqual(['Hier ist Home.']);

    spoken.shift()!.finish(true);
    await second;
    expect(ring).toEqual([true, false, true, false]);
  });

  it('holds a line for its reading time when no voice can say it', async () => {
    const { queue, ring } = harness({ speak: async () => false });
    let done = false;
    const line = queue.say('Ohne Stimme.');
    line.then(() => {
      done = true;
    });
    await vi.advanceTimersByTimeAsync(999);
    expect(done).toBe(false);
    expect(ring).toEqual([true]);
    await vi.advanceTimersByTimeAsync(1);
    await line;
    expect(ring).toEqual([true, false]);
  });

  it('skips the oldest waiting lines when the tour runs ahead', async () => {
    const { queue, spoken } = harness({ maxWaiting: 1 });
    const said: string[] = [];
    for (const text of ['eins', 'zwei', 'drei', 'vier']) {
      queue.say(text).then(() => said.push(text));
    }
    await vi.advanceTimersByTimeAsync(0);
    // "eins" is being said; of the waiting ones only the newest is kept.
    expect(said).toEqual(['zwei', 'drei']);
    spoken.shift()!.finish(true);
    await vi.advanceTimersByTimeAsync(0);
    expect(spoken.map((line) => line.text)).toEqual(['vier']);
  });

  it('stops speaking and drops the waiting lines on cancel', async () => {
    const { queue, spoken, ring, stopSpeaking } = harness();
    const lines = [queue.say('eins'), queue.say('zwei')];
    await vi.advanceTimersByTimeAsync(0);
    expect(spoken).toHaveLength(1);
    queue.cancel();
    await Promise.all(lines);
    expect(stopSpeaking).toHaveBeenCalledTimes(1);
    expect(queue.waiting()).toBe(0);
    expect(ring.at(-1)).toBe(false);
    // Nothing is held after the cancel: no timer is left.
    expect(vi.getTimerCount()).toBe(0);
  });

  it('ignores empty lines', async () => {
    const { queue, spoken } = harness();
    await queue.say('   ');
    expect(spoken).toHaveLength(0);
  });
});
