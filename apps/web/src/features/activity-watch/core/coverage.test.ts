import { describe, expect, it } from 'vitest';
import { mergeActivityEvents } from './blocks';
import { blocksByDay, dayCoverage, recordedMinutes } from './coverage';
import type { ActivityEvent } from './model';

function event(id: string, start: string, minutes: number): ActivityEvent {
  return {
    id,
    bucket: 'aw-watcher-window_host',
    app: 'Code',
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
