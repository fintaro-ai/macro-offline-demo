import { describe, expect, it } from 'vitest';
import { mergeCalendarOverlays } from '../calendar-team/core/merge';
import { toTimeLayerEvents } from './calendar-events';
import type { SharedTimeDay, TimeLayerMember } from './core/model';
import { TIME_LAYER_SOURCE_ID } from './core/model';

const ANNA: TimeLayerMember = {
  userId: 'anna',
  name: 'Anna S.',
  sharing: 'total',
};

function day(userId: string, date: string, minutes: number): SharedTimeDay {
  return { userId, date, minutes };
}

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
    expect(event?.calendar).toMatchObject({
      id: 'team-time:anna',
      name: 'Anna S.',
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

  it('keeps the viewer\u2019s own event authoritative when merged', () => {
    const layer = toTimeLayerEvents([day('anna', '2026-03-04', 60)], [ANNA]);
    const own = { ...layer[0], title: 'Mine' } as (typeof layer)[number];

    expect(mergeCalendarOverlays([own], layer)).toEqual([own]);
  });

  it('draws nothing for a person who shares nothing', () => {
    expect(
      toTimeLayerEvents(
        [day('tobias', '2026-03-04', 480)],
        [{ userId: 'tobias', name: 'Tobias S.', sharing: 'none' }]
      )
    ).toEqual([]);
  });
});
