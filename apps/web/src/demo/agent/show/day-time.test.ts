import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CallContext } from '../core/script';
import { dayMovesTo, later, msUntil } from './day-time';
import { passTime } from './recording';

vi.mock('./recording', () => ({ passTime: vi.fn() }));

afterEach(() => {
  vi.useRealTimers();
  vi.mocked(passTime).mockClear();
});

const at = (hours: number, minutes: number) =>
  new Date(2026, 11, 17, hours, minutes);

describe('the time of day in a film', () => {
  it('goes on to the time an act plays at', () => {
    expect(msUntil('14:05', at(9, 5))).toBe(5 * 60 * 60 * 1000);
  });

  it('never goes back', () => {
    expect(msUntil('10:20', at(11, 0))).toBe(0);
  });

  it('passes for an act that has a time, and not for one without', () => {
    vi.useFakeTimers({ now: at(9, 0) });
    dayMovesTo('09:30');
    expect(passTime).toHaveBeenLastCalledWith(30 * 60 * 1000);
    dayMovesTo(undefined);
    expect(passTime).toHaveBeenCalledTimes(1);
  });

  it('passes within an act', () => {
    const step = later(18);
    if (step.kind !== 'call') throw new Error('not a call');
    step.run({} as CallContext);
    expect(passTime).toHaveBeenCalledWith(18 * 60 * 1000);
  });
});
