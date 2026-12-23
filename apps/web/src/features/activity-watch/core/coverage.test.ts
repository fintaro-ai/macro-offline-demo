import { describe, expect, it } from 'vitest';
import { mergeActivityEvents } from './blocks';
import { blocksByDay, dayCoverage, recordedMinutes } from './coverage';
import type { ActivityEvent } from './model';

function event(
  id: string,
  start: string,
  minutes: number,
  app = 'Code'
): ActivityEvent {
  return {
    id,
    bucket: 'aw-watcher-window_host',
    app,
    start: new Date(start),
    durationSeconds: minutes * 60,
  };
}

describe('dayCoverage', () => {
  it('reports activity nobody has logged yet', () => {
    const blocks = mergeActivityEvents([
      event('a', '2026-03-04T09:00:00', 180),
    ]);

    expect(dayCoverage(blocks, 120)).toEqual({
      loggedMinutes: 120,
      recordedMinutes: 180,
      unloggedMinutes: 60,
      unrecordedMinutes: 0,
    });
  });

  it('reports logged time the computer never recorded, and nets nothing', () => {
    const blocks = mergeActivityEvents([event('a', '2026-03-04T09:00:00', 60)]);

    expect(dayCoverage(blocks, 240)).toMatchObject({
      unloggedMinutes: 0,
      unrecordedMinutes: 180,
    });
  });

  it('reads a day with no activity at all', () => {
    expect(dayCoverage([], 90)).toMatchObject({
      recordedMinutes: 0,
      unrecordedMinutes: 90,
    });
  });
});

describe('blocksByDay', () => {
  it('files each piece of a block that crossed midnight under its own day', () => {
    const byDay = blocksByDay(
      mergeActivityEvents([event('a', '2026-03-04T23:00:00', 120)])
    );

    expect([...byDay.keys()]).toEqual(['2026-03-04', '2026-03-05']);
    expect(recordedMinutes(byDay.get('2026-03-05') ?? [])).toBe(60);
  });
});

describe('recordedMinutes', () => {
  it('counts an hour spent in two applications as one hour', () => {
    const blocks = mergeActivityEvents([
      event('a', '2026-03-04T09:00:00', 60, 'Code'),
      event('b', '2026-03-04T09:00:00', 60, 'Chrome'),
    ]);

    expect(blocks).toHaveLength(2);
    expect(recordedMinutes(blocks)).toBe(60);
  });

  it('adds spans that do not touch', () => {
    const blocks = mergeActivityEvents([
      event('a', '2026-03-04T09:00:00', 60, 'Code'),
      event('b', '2026-03-04T11:00:00', 30, 'Chrome'),
    ]);

    expect(recordedMinutes(blocks)).toBe(90);
  });

  it('counts a partly overlapping pair once over the clock', () => {
    const blocks = mergeActivityEvents([
      event('a', '2026-03-04T09:00:00', 60, 'Code'),
      event('b', '2026-03-04T09:30:00', 60, 'Chrome'),
    ]);

    expect(recordedMinutes(blocks)).toBe(90);
  });

  it('does not inflate what looks unlogged when applications overlap', () => {
    const blocks = mergeActivityEvents([
      event('a', '2026-03-04T09:00:00', 60, 'Code'),
      event('b', '2026-03-04T09:00:00', 60, 'Chrome'),
    ]);

    expect(dayCoverage(blocks, 60)).toMatchObject({
      recordedMinutes: 60,
      unloggedMinutes: 0,
    });
  });
});
