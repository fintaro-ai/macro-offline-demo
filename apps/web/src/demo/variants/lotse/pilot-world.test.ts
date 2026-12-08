/** What the pilot counts of the demo world. */
import { describe, expect, it } from 'vitest';
import type { MacroBackend } from '../kit/data/macro-backend';
import { dayStart, readWorld, WEEK_DAYS, worldFrom } from './pilot-world';

const NOW = new Date(2026, 5, 10, 14, 30);

function at(dayOffset: number, hour: number): { start: Date } {
  return { start: new Date(2026, 5, 10 + dayOffset, hour) };
}

describe('worldFrom', () => {
  it('counts open tasks, today and the next seven days', () => {
    const world = worldFrom({
      tasks: [{ done: false }, { done: true }, { done: false }],
      agenda: [
        at(0, 9),
        at(0, 17),
        at(1, 10),
        at(WEEK_DAYS - 1, 8),
        at(WEEK_DAYS, 8),
        at(-1, 20),
      ],
      unreadMail: 3,
      now: NOW,
    });
    expect(world).toEqual({
      openTasks: 2,
      eventsToday: 2,
      eventsWeek: 4,
      unreadMail: 3,
    });
  });

  it('counts an event earlier today, and clamps a bad unread count', () => {
    const world = worldFrom({
      tasks: [],
      agenda: [at(0, 0)],
      unreadMail: -2.7,
      now: NOW,
    });
    expect(world.eventsToday).toBe(1);
    expect(world.unreadMail).toBe(0);
  });

  it('starts the day at local midnight', () => {
    expect(dayStart(NOW).getHours()).toBe(0);
    expect(dayStart(NOW).getDate()).toBe(10);
  });
});

describe('readWorld', () => {
  it('reads tasks and the agenda through the backend', async () => {
    const asked: [Date, Date][] = [];
    const backend: MacroBackend = {
      listTasks: async () => [
        { id: 'a', name: 'A', done: false, updatedAt: '' },
        { id: 'b', name: 'B', done: true, updatedAt: '' },
      ],
      setTaskDone: async () => undefined,
      listNotes: async () => [],
      createNote: async () => 'n',
      listAgenda: async (from, to) => {
        asked.push([from, to]);
        return [
          {
            id: 'e',
            title: 'E',
            start: new Date(2026, 5, 10, 16),
            end: new Date(2026, 5, 10, 17),
            allDay: false,
          },
        ];
      },
    };
    const world = await readWorld(backend, 5, NOW);
    expect(world).toEqual({
      openTasks: 1,
      eventsToday: 1,
      eventsWeek: 1,
      unreadMail: 5,
    });
    expect(asked[0]?.[0].getHours()).toBe(0);
    expect(asked[0]?.[1].getDate()).toBe(17);
  });
});
