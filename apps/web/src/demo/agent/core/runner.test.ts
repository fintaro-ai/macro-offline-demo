import { describe, expect, it } from 'vitest';
import {
  type AgentDriver,
  AgentStepError,
  type RunSnapshot,
  ScriptRunner,
  type StepEnv,
} from './runner';
import {
  type AgentScript,
  type AgentStep,
  click,
  pause,
  say,
  scene,
} from './script';
import { byRole } from './target';

type Call = {
  step: AgentStep;
  env: StepEnv;
  finish: () => void;
  fail: (error: Error) => void;
};

/** A driver whose steps finish when the test says so. */
function controlledDriver() {
  const calls: Call[] = [];
  const waiting: ((call: Call) => void)[] = [];
  const skipped: string[] = [];
  let settled = 0;

  const driver: AgentDriver = {
    perform: (step, env) =>
      new Promise<void>((resolve, reject) => {
        const call: Call = { step, env, finish: resolve, fail: reject };
        env.signal.addEventListener('abort', () =>
          reject(new DOMException('aborted', 'AbortError'))
        );
        calls.push(call);
        waiting.shift()?.(call);
      }),
    applies: (step) => step.when === undefined,
    settle: async () => {
      settled += 1;
    },
    noteSkipped: (label) => skipped.push(label),
  };

  /** The call number `index`, once the runner has made it. */
  const call = (index: number): Promise<Call> => {
    const made = calls[index];
    if (made) return Promise.resolve(made);
    return new Promise((resolve) => waiting.push(resolve));
  };

  return { driver, calls, call, skipped, settled: () => settled };
}

/** Collects snapshots and resolves once one matches. */
function snapshots() {
  const seen: RunSnapshot[] = [];
  const pending: { test: (s: RunSnapshot) => boolean; done: () => void }[] = [];
  return {
    seen,
    onChange: (snapshot: RunSnapshot) => {
      seen.push(snapshot);
      for (const entry of [...pending]) {
        if (!entry.test(snapshot)) continue;
        pending.splice(pending.indexOf(entry), 1);
        entry.done();
      }
    },
    until: (test: (snapshot: RunSnapshot) => boolean) =>
      new Promise<void>((done) => pending.push({ test, done })),
  };
}

const press = (name: string) => click(byRole('button', name), { label: name });

const TWO_SCENES: AgentScript = {
  id: 'two-scenes',
  title: 'Two scenes',
  scenes: [
    scene('first', 'First', [press('a'), press('b'), press('c')]),
    scene('second', 'Second', [press('d'), press('e')]),
  ],
};

describe('ScriptRunner', () => {
  it('performs every step in order and reports each one', async () => {
    const { driver, call } = controlledDriver();
    const runner = new ScriptRunner(TWO_SCENES, driver);
    const run = runner.start();

    for (let index = 0; index < 5; index++) (await call(index)).finish();
    const result = await run;

    expect(result.status).toBe('done');
    expect(result.outcomes.map((outcome) => outcome.label)).toEqual([
      'a',
      'b',
      'c',
      'd',
      'e',
    ]);
    expect(result.outcomes.every((outcome) => outcome.status === 'ok')).toBe(
      true
    );
    expect(result.outcomes[3]).toMatchObject({
      scene: 1,
      step: 0,
      attempts: 1,
    });
  });

  it('holds the next step while paused and goes on after resume', async () => {
    const { driver, calls, call } = controlledDriver();
    const watch = snapshots();
    const runner = new ScriptRunner(TWO_SCENES, driver, {
      onChange: watch.onChange,
    });
    const run = runner.start();

    const first = await call(0);
    runner.pause();
    const atSecondStep = watch.until(
      (snapshot) => snapshot.status === 'paused' && snapshot.stepIndex === 1
    );
    first.finish();
    await atSecondStep;
    expect(calls).toHaveLength(1);

    runner.resume();
    for (let index = 1; index < 5; index++) (await call(index)).finish();
    expect((await run).status).toBe('done');
  });

  it('skips ahead to the next scene without animation on next', async () => {
    const { driver, call } = controlledDriver();
    const runner = new ScriptRunner(TWO_SCENES, driver);
    const run = runner.start();

    const first = await call(0);
    expect(first.env.instant()).toBe(false);
    runner.next();
    first.finish();

    const second = await call(1);
    expect(second.env.instant()).toBe(true);
    second.finish();
    (await call(2)).finish();

    const nextScene = await call(3);
    expect(nextScene.env.instant()).toBe(false);
    nextScene.finish();
    (await call(4)).finish();
    expect((await run).status).toBe('done');
  });

  it('pauses again where the next scene starts when next is pressed while paused', async () => {
    const { driver, calls, call } = controlledDriver();
    const watch = snapshots();
    const runner = new ScriptRunner(TWO_SCENES, driver, {
      onChange: watch.onChange,
    });
    const run = runner.start();

    const first = await call(0);
    runner.pause();
    const pausedAtSecondScene = watch.until(
      (snapshot) => snapshot.status === 'paused' && snapshot.sceneIndex === 1
    );
    runner.next();
    first.finish();
    (await call(1)).finish();
    (await call(2)).finish();
    await pausedAtSecondScene;
    expect(calls).toHaveLength(3);

    runner.resume();
    (await call(3)).finish();
    (await call(4)).finish();
    expect((await run).status).toBe('done');
  });

  it('puts the screen in order before the first step of a run', async () => {
    const { driver, call, settled } = controlledDriver();
    const runner = new ScriptRunner(TWO_SCENES, driver);
    const run = runner.start();

    const first = await call(0);
    expect(settled()).toBe(1);
    expect(first.step.label).toBe('a');

    await runner.stop();
    expect((await run).status).toBe('stopped');
  });

  it('restarts the scene on previous, after putting the screen in order', async () => {
    const { driver, call, settled } = controlledDriver();
    const runner = new ScriptRunner(TWO_SCENES, driver);
    const run = runner.start();

    (await call(0)).finish();
    (await call(1)).finish();
    const third = await call(2);
    runner.previous();

    const again = await call(3);
    expect(third.env.signal.aborted).toBe(true);
    // Once before the run's first step, once for the jump back.
    expect(settled()).toBe(2);
    expect(again.step.label).toBe('a');

    again.finish();
    for (let index = 4; index < 8; index++) (await call(index)).finish();
    expect((await run).status).toBe('done');
  });

  it('goes back one scene on previous when the scene has just begun', async () => {
    const { driver, call } = controlledDriver();
    const runner = new ScriptRunner(TWO_SCENES, driver);
    const run = runner.start();

    for (let index = 0; index < 3; index++) (await call(index)).finish();
    await call(3);
    runner.previous();

    const again = await call(4);
    expect(again.step.label).toBe('a');
    runner.stop();
    expect((await run).status).toBe('stopped');
  });

  it('stops in the middle of a step', async () => {
    const { driver, call } = controlledDriver();
    const watch = snapshots();
    const runner = new ScriptRunner(TWO_SCENES, driver, {
      onChange: watch.onChange,
    });
    const run = runner.start();

    const first = await call(0);
    runner.stop();
    const result = await run;

    expect(result.status).toBe('stopped');
    expect(first.env.signal.aborted).toBe(true);
    expect(watch.seen.at(-1)?.status).toBe('stopped');
  });

  it('retries a failing step once, then stops with what was expected', async () => {
    const { driver, call } = controlledDriver();
    const runner = new ScriptRunner(TWO_SCENES, driver);
    const run = runner.start();

    (await call(0)).fail(new AgentStepError('button "a" did not show'));
    (await call(1)).fail(new AgentStepError('button "a" did not show'));
    const result = await run;

    expect(result.status).toBe('failed');
    expect(result.error).toBe('a: button "a" did not show');
    expect(result.outcomes).toMatchObject([{ status: 'failed', attempts: 2 }]);
  });

  it('skips a failing step that allows it and says so', async () => {
    const { driver, call, skipped } = controlledDriver();
    const script: AgentScript = {
      id: 'skip',
      title: 'Skip',
      scenes: [
        scene('only', 'Only', [
          click(byRole('button', 'x'), {
            label: 'x',
            onFail: 'skip',
            retries: 0,
          }),
          press('y'),
        ]),
      ],
    };
    const runner = new ScriptRunner(script, driver);
    const run = runner.start();

    (await call(0)).fail(new AgentStepError('button "x" did not show'));
    (await call(1)).finish();
    const result = await run;

    expect(result.status).toBe('done');
    expect(result.outcomes.map((outcome) => outcome.status)).toEqual([
      'skipped',
      'ok',
    ]);
    expect(skipped).toEqual(['x']);
  });

  it('leaves out a step whose condition says no', async () => {
    const { driver, calls, call } = controlledDriver();
    const script: AgentScript = {
      id: 'when',
      title: 'When',
      scenes: [
        scene('only', 'Only', [
          click(byRole('button', 'x'), { label: 'x', when: () => false }),
          press('y'),
        ]),
      ],
    };
    const runner = new ScriptRunner(script, driver);
    const run = runner.start();

    (await call(0)).finish();
    const result = await run;

    expect(calls).toHaveLength(1);
    expect(result.outcomes.map((outcome) => outcome.status)).toEqual([
      'not-needed',
      'ok',
    ]);
  });

  it("fails a step that outlasts its timeout, with the step's own reason", async () => {
    const driver: AgentDriver = {
      perform: (_step, env) =>
        new Promise<void>((_resolve, reject) => {
          env.signal.addEventListener('abort', () =>
            reject(new AgentStepError('button "slow" did not show'))
          );
        }),
      applies: () => true,
      settle: async () => undefined,
      noteSkipped: () => undefined,
    };
    const script: AgentScript = {
      id: 'timeout',
      title: 'Timeout',
      scenes: [
        scene('only', 'Only', [
          click(byRole('button', 'slow'), {
            label: 'slow',
            timeoutMs: 5,
            retries: 0,
          }),
        ]),
      ],
    };

    const result = await new ScriptRunner(script, driver).start();

    expect(result.status).toBe('failed');
    expect(result.error).toBe('slow: button "slow" did not show (after 0 s)');
  });

  it('restarts the scene once when a step fails after the visitor took over', async () => {
    const { driver, call, settled } = controlledDriver();
    const watch = snapshots();
    const runner = new ScriptRunner(TWO_SCENES, driver, {
      onChange: watch.onChange,
    });
    const run = runner.start();

    (await call(0)).finish();
    const second = await call(1);
    runner.pause('takeover');
    expect(watch.seen.at(-1)?.status).toBe('takeover');
    runner.resume();
    // The visitor closed what the step needed: it fails on both attempts.
    second.fail(new AgentStepError('button "b" went away'));
    (await call(2)).fail(new AgentStepError('button "b" went away'));

    const again = await call(3);
    expect(again.step.label).toBe('a');
    expect(settled()).toBe(2);

    again.finish();
    for (let index = 4; index < 8; index++) (await call(index)).finish();
    const result = await run;
    expect(result.status).toBe('done');
    expect(result.error).toBeUndefined();
  });

  it('lets script time pass faster at a higher speed and holds it while paused', async () => {
    const waited: number[] = [];
    const driver: AgentDriver = {
      perform: async (step, env) => {
        const started = Date.now();
        if (step.kind === 'pause') await env.sleep(step.ms);
        waited.push(Date.now() - started);
      },
      applies: () => true,
      settle: async () => undefined,
      noteSkipped: () => undefined,
    };
    const script: AgentScript = {
      id: 'speed',
      title: 'Speed',
      scenes: [scene('only', 'Only', [pause(400), say('done', { holdMs: 0 })])],
    };

    const result = await new ScriptRunner(script, driver, {
      speed: 20,
    }).start();

    expect(result.status).toBe('done');
    expect(waited[0]).toBeLessThan(200);
  });
});
