/**
 * Steps a `call` performs itself: they end with the call and wait with the
 * run, like the steps of a scene.
 *
 *   bunx vitest run --project demo src/demo/agent/runtime/driver.test.ts
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ScriptRunner } from '../core/runner';
import {
  type AgentStep,
  call,
  type ScriptContext,
  scene,
  waitFor,
} from '../core/script';
import { byData } from '../core/target';
import { createDriver } from './driver';
import { createHands } from './hands';
import { createStage } from './stage';

const SECOND_MS = 1000;

function runnerOf(steps: AgentStep[]): ScriptRunner {
  const driver = createDriver({
    stage: createStage(),
    context: { locale: 'de', language: 'de' } as ScriptContext,
    pointer: 'mouse',
    hands: createHands({
      settings: { mistakes: false, seed: 1 },
      scriptId: 'probe',
      locale: 'de',
    }),
    skippedNote: (label) => label,
    waitingNote: () => '',
  });
  return new ScriptRunner(
    { id: 'probe', title: 'probe', scenes: [scene('one', 'one', steps)] },
    driver
  );
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('a step performed inside a call', () => {
  it('does not begin once the run was stopped', async () => {
    const later = vi.fn();
    const runner = runnerOf([
      call(async (screen) => {
        await screen.perform(call(() => runner.stop()));
        await screen.perform(call(later));
      }),
    ]);

    expect((await runner.start()).status).toBe('stopped');
    await vi.advanceTimersByTimeAsync(SECOND_MS);
    expect(later).not.toHaveBeenCalled();
  });

  it('has its time to itself: a held run does not use it up', async () => {
    const gaveUp = vi.fn();
    const target = byData('never', 'there');
    const runner = runnerOf([
      call(async (screen) => {
        const step = waitFor({ target, timeoutMs: 5 * SECOND_MS });
        await screen.perform(step).catch(gaveUp);
      }),
    ]);
    const played = runner.start();
    await vi.advanceTimersByTimeAsync(SECOND_MS);

    runner.pause('paused');
    await vi.advanceTimersByTimeAsync(60 * SECOND_MS);
    expect(gaveUp).not.toHaveBeenCalled();

    runner.resume();
    await vi.advanceTimersByTimeAsync(3 * SECOND_MS);
    expect(gaveUp).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(3 * SECOND_MS);
    expect(gaveUp).toHaveBeenCalledOnce();
    expect((await played).status).toBe('done');
  });
});
