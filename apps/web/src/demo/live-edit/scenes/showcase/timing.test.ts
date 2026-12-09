import { describe, expect, it } from 'vitest';
import type { PlanStep } from '../../types';
import { nominalDurationMs, scheduled, stretchWaits } from './timing';

const WAIT = (ms: number): PlanStep => ({ kind: 'wait', ms });

describe('nominalDurationMs', () => {
  it('adds the waits and the typing', () => {
    const typed: PlanStep = {
      kind: 'type',
      target: 'a',
      text: { de: 'Hallo Welt', en: 'Hello world' },
      slips: false,
    };
    const waitOnly = nominalDurationMs([WAIT(1000), WAIT(500)]);
    expect(waitOnly).toBe(1500);
    expect(nominalDurationMs([WAIT(1000), typed])).toBeGreaterThan(1000);
  });

  it('is the same for the same seed', () => {
    const steps: PlanStep[] = [
      {
        kind: 'type',
        target: 'a',
        text: { de: 'ein kurzer Satz', en: 'a short sentence' },
      },
    ];
    expect(nominalDurationMs(steps, 'x')).toBe(nominalDurationMs(steps, 'x'));
  });
});

describe('stretchWaits', () => {
  const steps: PlanStep[] = [
    WAIT(1000),
    { kind: 'status', text: { de: 'a', en: 'a' } },
    WAIT(3000),
  ];

  it('lengthens the waits to about the target and keeps their order', () => {
    const stretched = stretchWaits(steps, 8000, 's');
    expect(nominalDurationMs(stretched, 's')).toBeGreaterThan(7900);
    expect(nominalDurationMs(stretched, 's')).toBeLessThan(8100);
    expect(stretched.map((step) => step.kind)).toEqual([
      'wait',
      'status',
      'wait',
    ]);
  });

  it('never shortens a plan that is long enough, and never changes its input', () => {
    const copy = JSON.stringify(steps);
    expect(stretchWaits(steps, 1000, 's')).toEqual(steps);
    stretchWaits(steps, 9000, 's');
    expect(JSON.stringify(steps)).toBe(copy);
  });

  it('leaves a plan without waits alone', () => {
    const typed: PlanStep[] = [{ kind: 'status', text: { de: 'a', en: 'a' } }];
    expect(stretchWaits(typed, 50_000, 's')).toEqual(typed);
  });
});

describe('scheduled', () => {
  it('puts a wait in front of a group that would start too early', () => {
    const plan = scheduled([{ at: 5000, steps: [WAIT(100)] }], 1000);
    expect(plan[0]).toEqual({ kind: 'wait', ms: 4000 });
  });

  it('lets a group that is late just start late', () => {
    const plan = scheduled(
      [
        { at: 0, steps: [WAIT(3000)] },
        { at: 1000, steps: [WAIT(10)] },
      ],
      0
    );
    expect(plan).toEqual([WAIT(3000), WAIT(10)]);
  });
});
