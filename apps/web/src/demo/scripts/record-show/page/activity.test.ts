import { describe, expect, it } from 'vitest';
import { Activity } from './activity';

/** Real time that passes only while the page waits for other threads. */
function page() {
  let now = 0;
  const task = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
  return new Activity({
    now: () => now,
    hop: task,
    pause: async () => {
      now += 100;
      await task();
    },
  });
}

describe('Activity.settle', () => {
  it('waits for open work and for what follows from it', async () => {
    const activity = page();
    const { promise, resolve } = Promise.withResolvers<void>();
    const log: string[] = [];
    const work = async () => {
      await activity.follow(promise);
      await activity.follow(Promise.resolve());
      log.push('done');
    };
    const working = work();
    setTimeout(resolve, 0);

    expect(await activity.settle()).toBe(true);
    expect(log).toEqual(['done']);
    await working;
  });

  it('gives up on work that never ends, once', async () => {
    const activity = page();
    activity.begin();
    expect(await activity.settle()).toBe(false);
    expect(await activity.settle()).toBe(true);
  });
});
