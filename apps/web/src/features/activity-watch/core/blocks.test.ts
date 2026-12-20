import { describe, expect, it } from 'vitest';
import { mergeActivityEvents } from './blocks';
import type { ActivityEvent } from './model';

function event(
  id: string,
  app: string,
  start: string,
  minutes: number
): ActivityEvent {
  return {
    id,
    bucket: 'aw-watcher-window_host',
    app,
    start: new Date(start),
    durationSeconds: minutes * 60,
  };
}

describe('mergeActivityEvents', () => {
  it('joins events of one app across a gap within tolerance', () => {
    const blocks = mergeActivityEvents([
      event('a', 'Code', '2026-03-04T09:00:00', 20),
      event('b', 'Code', '2026-03-04T09:23:00', 25),
    ]);

    expect(blocks).toHaveLength(1);
    expect(blocks[0]?.minutes).toBe(48);
    expect(blocks[0]?.eventIds).toEqual(['a', 'b']);
  });

  it('breaks a block when the gap is longer than tolerance', () => {
    const blocks = mergeActivityEvents([
      event('a', 'Code', '2026-03-04T09:00:00', 20),
      event('b', 'Code', '2026-03-04T10:00:00', 20),
    ]);

    expect(blocks.map((block) => block.minutes)).toEqual([20, 20]);
  });

  it('keeps applications apart even while they interleave', () => {
    const blocks = mergeActivityEvents([
      event('a', 'Code', '2026-03-04T09:00:00', 30),
      event('b', 'Slack', '2026-03-04T09:10:00', 10),
      event('c', 'Code', '2026-03-04T09:31:00', 10),
    ]);

    expect(blocks.map((block) => block.app)).toEqual(['Code', 'Slack']);
    expect(blocks.find((block) => block.app === 'Code')?.minutes).toBe(41);
  });

  it('counts overlapping events from two watchers once', () => {
    const blocks = mergeActivityEvents([
      event('a', 'Code', '2026-03-04T09:00:00', 30),
      event('b', 'Code', '2026-03-04T09:10:00', 10),
    ]);

    expect(blocks[0]?.minutes).toBe(30);
  });

  it('reads events that arrive out of order', () => {
    const blocks = mergeActivityEvents([
      event('b', 'Code', '2026-03-04T09:20:00', 20),
      event('a', 'Code', '2026-03-04T09:00:00', 20),
    ]);

    expect(blocks).toHaveLength(1);
    expect(blocks[0]?.eventIds).toEqual(['a', 'b']);
  });

  it('cuts a block that crosses midnight, so each piece has one date', () => {
    const blocks = mergeActivityEvents([
      event('a', 'Code', '2026-03-04T23:30:00', 60),
    ]);

    expect(blocks.map((block) => block.minutes)).toEqual([30, 30]);
    expect(blocks[0]?.end.getDate()).toBe(5);
    expect(blocks[1]?.start.getDate()).toBe(5);
  });

  it('drops runs shorter than the floor', () => {
    const blocks = mergeActivityEvents([
      event('a', 'Code', '2026-03-04T09:00:00', 2),
      event('b', 'Slack', '2026-03-04T10:00:00', 30),
    ]);

    expect(blocks.map((block) => block.app)).toEqual(['Slack']);
  });

  it('terminates and cuts correctly on a 25-hour day', () => {
    // The clocks go back at 03:00 on 2026-10-25 in Europe/Vienna and at
    // 02:00 on 2026-11-01 in America/New_York, so one local day is 25 hours.
    const blocks = mergeActivityEvents([
      event('a', 'Code', '2026-10-25T22:00:00', 240),
    ]);

    expect(blocks.length).toBeLessThanOrEqual(2);
    expect(blocks.reduce((total, block) => total + block.minutes, 0)).toBe(240);
    expect(new Set(blocks.map((block) => block.id)).size).toBe(blocks.length);
  });

  it('cuts at local midnight on a 23-hour day, not 24 fixed hours', () => {
    // The clocks go forward on 2026-03-29 in Europe/Vienna and on
    // 2026-03-08 in America/New_York.
    const blocks = mergeActivityEvents([
      event('a', 'Code', '2026-03-29T22:00:00', 240),
    ]);

    // Every piece begins and ends inside one local date.
    for (const block of blocks) {
      const lastInstant = new Date(block.end.getTime() - 1);
      expect(lastInstant.getDate()).toBe(block.start.getDate());
    }
    expect(blocks.reduce((total, block) => total + block.minutes, 0)).toBe(240);
  });

  it('keeps both pieces of a block that cleared the floor before the cut', () => {
    const blocks = mergeActivityEvents([
      event('a', 'Code', '2026-03-04T23:57:00', 6),
    ]);

    expect(blocks.map((block) => block.minutes)).toEqual([3, 3]);
  });

  it('never offers more minutes than were recorded', () => {
    // 4 min 40 s is under the five-minute floor, and rounding it up would
    // both pass the floor and offer time nobody worked.
    expect(
      mergeActivityEvents([
        {
          ...event('a', 'Code', '2026-03-04T09:00:00', 0),
          durationSeconds: 280,
        },
      ])
    ).toEqual([]);
  });

  it('ignores an event with no duration', () => {
    expect(
      mergeActivityEvents([event('a', 'Code', '2026-03-04T09:00:00', 0)])
    ).toEqual([]);
  });
});
