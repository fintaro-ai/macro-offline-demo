import { beforeEach, describe, expect, it } from 'vitest';
import { type NativeTime, ShowClock } from './clock';

/** A browser whose own timers and frames never fire by themselves. */
function browser() {
  let real = 1000;
  const waiting = new Map<number, () => void>();
  let last = 0;
  const native: NativeTime = {
    now: () => real,
    setTimeout: (run) => {
      last += 1;
      waiting.set(last, run);
      return last;
    },
    clearTimeout: (handle) => waiting.delete(handle),
    requestFrame: (run) => {
      last += 1;
      waiting.set(last, () => run(real));
      return last;
    },
    cancelFrame: (handle) => waiting.delete(handle),
    hop: () => new Promise((resolve) => setTimeout(resolve, 0)),
    report: (error) => errors.push(error),
  };
  const errors: unknown[] = [];
  return {
    native,
    errors,
    waiting,
    pass: (ms: number) => {
      real += ms;
    },
  };
}

const settled = async () => undefined;

describe('ShowClock', () => {
  let page: ReturnType<typeof browser>;
  let clock: ShowClock;
  let log: [string, number][];
  const note = (name: string) => log.push([name, clock.now() - 1000]);

  beforeEach(() => {
    page = browser();
    clock = new ShowClock(page.native);
    log = [];
  });

  it('stands still while real time passes, and moves only when told', async () => {
    clock.freeze();
    page.pass(700);
    expect(clock.now()).toBe(1000);
    await clock.advance(1040, settled);
    expect(clock.now()).toBe(1040);
  });

  it('runs timers in the order they are due, each at its own time', async () => {
    clock.freeze();
    clock.setTimer({ run: () => note('late'), delay: 30 });
    clock.setTimer({
      run: () => {
        note('early');
        clock.setTimer({ run: () => note('nested'), delay: 10 });
      },
      delay: 12,
    });
    clock.requestFrame(() => note('frame'));
    await clock.advance(1040, settled);
    expect(log).toEqual([
      ['early', 12],
      ['nested', 22],
      ['late', 30],
      ['frame', 40],
    ]);
  });

  it('lets a promise that waited for a timer go on before the next timer', async () => {
    clock.freeze();
    const wait = (ms: number) =>
      new Promise<void>((resolve) => {
        clock.setTimer({ run: resolve, delay: ms });
      });
    const work = async () => {
      await wait(5);
      note('first');
      await wait(5);
      note('second');
    };
    work();
    clock.setTimer({ run: () => note('other'), delay: 12 });
    await clock.advance(1033, settled);
    expect(log).toEqual([
      ['first', 5],
      ['second', 10],
      ['other', 12],
    ]);
  });

  it('keeps an interval even and stops it when it is cleared', async () => {
    clock.freeze();
    const id = clock.setTimer({
      run: () => {
        note('tick');
        if (log.length === 3) clock.clearTimer(id);
      },
      delay: 25,
      repeat: true,
    });
    await clock.advance(1060, settled);
    await clock.advance(1200, settled);
    expect(log).toEqual([
      ['tick', 25],
      ['tick', 50],
      ['tick', 75],
    ]);
  });

  it('gives a frame asked for within a frame to the next one', async () => {
    clock.freeze();
    const loop = () => {
      note('frame');
      clock.requestFrame(loop);
    };
    clock.requestFrame(loop);
    await clock.advance(1033, settled);
    await clock.advance(1066, settled);
    expect(log).toEqual([
      ['frame', 33],
      ['frame', 66],
    ]);
  });

  it('ends the frame although timers without delay set each other', async () => {
    clock.freeze();
    const again = () => {
      log.push(['again', clock.now()]);
      clock.setTimer({ run: again, delay: 0 });
    };
    again();
    await clock.advance(1033, settled);
    expect(log.length).toBeLessThan(20);
    expect(log.length).toBeGreaterThan(8);
  });

  it('takes over what waited on the browser’s own clock', async () => {
    clock.setTimer({ run: () => note('timer'), delay: 100 });
    clock.requestFrame(() => note('frame'));
    expect(page.waiting.size).toBe(2);
    page.pass(90);

    clock.freeze();
    expect(page.waiting.size).toBe(0);
    await clock.advance(1110, settled);
    expect(log).toEqual([
      ['timer', 100],
      ['frame', 110],
    ]);
  });

  it('reports what a callback throws and goes on', async () => {
    clock.freeze();
    const error = new Error('broken');
    clock.setTimer({
      run: () => {
        throw error;
      },
      delay: 1,
    });
    clock.setTimer({ run: () => note('next'), delay: 2 });
    await clock.advance(1033, settled);
    expect(page.errors).toEqual([error]);
    expect(log).toEqual([['next', 2]]);
  });

  it('forgets the timers of a window that is gone', async () => {
    clock.freeze();
    clock.setTimer({ run: () => note('gone'), delay: 5, alive: () => false });
    await clock.advance(1033, settled);
    expect(log).toEqual([]);
  });
});
