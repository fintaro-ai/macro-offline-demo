import { describe, expect, it } from 'vitest';
import { SimClock, type SimTimers } from './clock';

/** Timers driven by hand: `advance(ms)` runs what falls due, in order. */
function fakeTimers() {
  let now = 0;
  let nextId = 0;
  const pending = new Map<number, { at: number; run: () => void }>();
  const timers: SimTimers = {
    now: () => now,
    set: (run, ms) => {
      nextId += 1;
      pending.set(nextId, { at: now + ms, run });
      return nextId;
    },
    clear: (handle) => {
      pending.delete(handle as number);
    },
  };
  const advance = async (ms: number) => {
    const until = now + ms;
    for (;;) {
      const due = [...pending.entries()]
        .filter(([, timer]) => timer.at <= until)
        .sort((a, b) => a[1].at - b[1].at)[0];
      if (!due) break;
      pending.delete(due[0]);
      now = due[1].at;
      due[1].run();
      await Promise.resolve();
    }
    now = until;
    await Promise.resolve();
  };
  return { timers, advance, pending: () => pending.size };
}

function track(promise: Promise<void>) {
  const state: { done: boolean; settled?: Promise<void> } = { done: false };
  state.settled = promise.then(() => {
    state.done = true;
  });
  return state;
}

describe('SimClock', () => {
  it('ends a wait after its time at 1x', async () => {
    const { timers, advance } = fakeTimers();
    const clock = new SimClock({ timers });
    const wait = track(clock.wait(1_000, 'gap'));
    await advance(999);
    expect(wait.done).toBe(false);
    await advance(1);
    expect(wait.done).toBe(true);
    expect(clock.pending()).toBe(0);
  });

  it('scales the time left when the speed changes', async () => {
    const { timers, advance } = fakeTimers();
    const clock = new SimClock({ timers });
    const wait = track(clock.wait(10_000, 'gap'));
    await advance(2_000);
    // 8 s of simulated time left; at 4x that is 2 s.
    clock.setSpeed(4);
    expect(clock.nextGapIn()).toBe(8_000);
    await advance(1_999);
    expect(wait.done).toBe(false);
    await advance(1);
    expect(wait.done).toBe(true);
  });

  it('runs at half speed', async () => {
    const { timers, advance } = fakeTimers();
    const clock = new SimClock({ timers, speed: 0.5 });
    const wait = track(clock.wait(1_000));
    await advance(1_999);
    expect(wait.done).toBe(false);
    await advance(1);
    expect(wait.done).toBe(true);
  });

  it('holds every wait while paused and keeps what was left', async () => {
    const { timers, advance, pending } = fakeTimers();
    const clock = new SimClock({ timers });
    const gap = track(clock.wait(5_000, 'gap'));
    const beat = track(clock.wait(1_000, 'beat'));
    await advance(400);
    clock.pause();
    expect(pending()).toBe(0);
    await advance(60_000);
    expect(gap.done).toBe(false);
    expect(beat.done).toBe(false);
    expect(clock.nextGapIn()).toBe(4_600);
    clock.resume();
    await advance(600);
    expect(beat.done).toBe(true);
    expect(gap.done).toBe(false);
    await advance(4_000);
    expect(gap.done).toBe(true);
  });

  it('starts a wait made while paused only on resume', async () => {
    const { timers, advance } = fakeTimers();
    const clock = new SimClock({ timers, paused: true });
    const wait = track(clock.wait(100));
    await advance(10_000);
    expect(wait.done).toBe(false);
    clock.resume();
    await advance(100);
    expect(wait.done).toBe(true);
  });

  it('ends only the gaps on step, even while paused', async () => {
    const { timers, advance } = fakeTimers();
    const clock = new SimClock({ timers });
    const gap = track(clock.wait(30_000, 'gap'));
    const beat = track(clock.wait(30_000, 'beat'));
    expect(clock.step()).toBe(true);
    await advance(0);
    expect(gap.done).toBe(true);
    expect(beat.done).toBe(false);
    expect(clock.step()).toBe(false);
    clock.release();
    await advance(0);
    expect(beat.done).toBe(true);
  });

  it('never ends a gap by itself when manual, and ends beats at once', async () => {
    const { timers, advance, pending } = fakeTimers();
    const clock = new SimClock({ timers, manual: true });
    const gap = track(clock.wait(10, 'gap'));
    const beat = track(clock.wait(10_000, 'beat'));
    await advance(0);
    expect(beat.done).toBe(true);
    await advance(3_600_000);
    expect(gap.done).toBe(false);
    expect(pending()).toBe(0);
    clock.step();
    await advance(0);
    expect(gap.done).toBe(true);
  });

  it('holds manual beats while paused', async () => {
    const { timers, advance } = fakeTimers();
    const clock = new SimClock({ timers, manual: true, paused: true });
    const beat = track(clock.wait(10, 'beat'));
    await advance(0);
    expect(beat.done).toBe(false);
    clock.resume();
    await advance(0);
    expect(beat.done).toBe(true);
  });

  it('tells listeners about pauses and speed changes', () => {
    const { timers } = fakeTimers();
    const clock = new SimClock({ timers });
    let calls = 0;
    const off = clock.onChange(() => {
      calls += 1;
    });
    clock.pause();
    clock.pause();
    clock.setSpeed(2);
    clock.setSpeed(2);
    clock.resume();
    off();
    clock.pause();
    expect(calls).toBe(3);
  });
});
