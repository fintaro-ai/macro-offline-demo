import { describe, expect, it } from 'vitest';
import { mergeCalendarOverlays } from '../../calendar-team/core/merge';
import { drawableMembers, toTimeLayerEvents } from './layer';
import type { SharedTimeDay, TimeLayerMember } from './model';
import { TIME_LAYER_SOURCE_ID } from './model';

const LENA: TimeLayerMember = {
  userId: 'lena',
  name: 'Lena H.',
  sharing: 'details',
};
const ANNA: TimeLayerMember = {
  userId: 'anna',
  name: 'Anna S.',
  sharing: 'total',
};
const TOBIAS: TimeLayerMember = {
  userId: 'tobias',
  name: 'Tobias S.',
  sharing: 'none',
};

function day(userId: string, date: string, minutes: number): SharedTimeDay {
  return { userId, date, minutes };
}

describe('drawableMembers', () => {
  it('leaves out everyone who shares nothing', () => {
    expect(
      drawableMembers([LENA, ANNA, TOBIAS]).map((member) => member.userId)
    ).toEqual(['lena', 'anna']);
  });
});

describe('toTimeLayerEvents', () => {
  it('draws one all-day event per day, with an exclusive end', () => {
    const [event] = toTimeLayerEvents([day('anna', '2026-03-04', 380)], [ANNA]);

    expect(event).toMatchObject({
      allDay: true,
      start: '2026-03-04',
      end: '2026-03-05',
      title: 'Anna S.: 6h 20m',
      isReadOnly: true,
      sourceCalendarIds: [TIME_LAYER_SOURCE_ID],
    });
  });

  it('grants no capability and claims nothing about availability', () => {
    const [event] = toTimeLayerEvents([day('anna', '2026-03-04', 60)], [ANNA]);

    expect(Object.values(event?.viewerCan ?? {})).not.toContain(true);
    expect(event?.teamProjection).toEqual({ ownerId: 'anna', kind: 'busy' });
    expect(event?.teamProjection).not.toHaveProperty(
      'contributesToAvailability'
    );
  });

  it('lists tasks longest first for someone sharing details', () => {
    const [event] = toTimeLayerEvents(
      [
        {
          userId: 'lena',
          date: '2026-03-04',
          minutes: 180,
          tasks: [
            { taskId: 't1', name: 'Review', minutes: 45 },
            { taskId: 't2', name: 'Migration', minutes: 135 },
          ],
        },
      ],
      [LENA]
    );

    expect(event?.description).toBe('Migration: 2h 15m\nReview: 45m');
    expect(event?.teamProjection?.kind).toBe('details');
  });

  it('never names a task for someone who shares only a total', () => {
    const [event] = toTimeLayerEvents(
      [
        {
          userId: 'anna',
          date: '2026-03-04',
          minutes: 180,
          tasks: [{ taskId: 't2', name: 'Migration', minutes: 180 }],
        },
      ],
      [ANNA]
    );

    expect(JSON.stringify(event)).not.toContain('Migration');
  });

  it('draws nothing for someone who shares nothing', () => {
    expect(
      toTimeLayerEvents([day('tobias', '2026-03-04', 480)], [TOBIAS])
    ).toEqual([]);
  });

  it('draws nothing for a person the member list does not hold', () => {
    expect(toTimeLayerEvents([day('max', '2026-03-04', 480)], [ANNA])).toEqual(
      []
    );
  });

  it('skips an empty day and an unreadable date', () => {
    expect(
      toTimeLayerEvents(
        [day('anna', '2026-03-04', 0), day('anna', 'not-a-date', 60)],
        [ANNA]
      )
    ).toEqual([]);
  });

  it('orders by day, then by name', () => {
    const events = toTimeLayerEvents(
      [
        day('lena', '2026-03-05', 60),
        day('anna', '2026-03-04', 60),
        day('lena', '2026-03-04', 60),
      ],
      [LENA, ANNA]
    );

    expect(events.map((event) => event.title)).toEqual([
      'Anna S.: 1h',
      'Lena H.: 1h',
      'Lena H.: 1h',
    ]);
  });

  it('keeps the viewer\u2019s own events authoritative when merged', () => {
    const layer = toTimeLayerEvents([day('anna', '2026-03-04', 60)], [ANNA]);
    const own = { ...layer[0], title: 'Mine' } as (typeof layer)[number];

    expect(mergeCalendarOverlays([own], layer)).toEqual([own]);
  });
});
