import { describe, expect, it } from 'vitest';
import { drawableMembers, timeLayerDays } from './layer';
import type { SharedTimeDay, TimeLayerMember } from './model';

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

describe('timeLayerDays', () => {
  it('reads one day per share, ending on the next date', () => {
    const [entry] = timeLayerDays([day('anna', '2026-03-04', 380)], [ANNA]);

    expect(entry).toEqual({
      ownerId: 'anna',
      ownerName: 'Anna S.',
      sourceId: 'team-time:anna',
      date: '2026-03-04',
      endDate: '2026-03-05',
      title: 'Anna S.: 6h 20m',
      kind: 'busy',
    });
  });

  it('lists tasks longest first for someone sharing details', () => {
    const [entry] = timeLayerDays(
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

    expect(entry?.description).toBe('Migration: 2h 15m\nReview: 45m');
    expect(entry?.kind).toBe('details');
  });

  it('never names a task for someone who shares only a total', () => {
    const [entry] = timeLayerDays(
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

    expect(JSON.stringify(entry)).not.toContain('Migration');
  });

  it('draws nothing for someone who shares nothing', () => {
    expect(timeLayerDays([day('tobias', '2026-03-04', 480)], [TOBIAS])).toEqual(
      []
    );
  });

  it('draws nothing for a person the member list does not hold', () => {
    expect(timeLayerDays([day('max', '2026-03-04', 480)], [ANNA])).toEqual([]);
  });

  it('skips an empty day and an unreadable date', () => {
    expect(
      timeLayerDays(
        [day('anna', '2026-03-04', 0), day('anna', 'not-a-date', 60)],
        [ANNA]
      )
    ).toEqual([]);
  });

  it('orders by day, then by name', () => {
    const entries = timeLayerDays(
      [
        day('lena', '2026-03-05', 60),
        day('anna', '2026-03-04', 60),
        day('lena', '2026-03-04', 60),
      ],
      [LENA, ANNA]
    );

    expect(entries.map((entry) => entry.title)).toEqual([
      'Anna S.: 1h',
      'Lena H.: 1h',
      'Lena H.: 1h',
    ]);
  });
});

describe('drawableMembers, on a sharing value this build does not know', () => {
  it('draws nothing rather than everything', () => {
    const unknown = {
      userId: 'max',
      name: 'Max G.',
      sharing: 'requested' as unknown as TimeLayerMember['sharing'],
    };

    expect(drawableMembers([unknown])).toEqual([]);
    expect(timeLayerDays([day('max', '2026-03-04', 480)], [unknown])).toEqual(
      []
    );
  });

  it('draws nothing when a setting is missing altogether', () => {
    const unset = {
      userId: 'max',
      name: 'Max G.',
      sharing: undefined as unknown as TimeLayerMember['sharing'],
    };

    expect(timeLayerDays([day('max', '2026-03-04', 480)], [unset])).toEqual([]);
  });

  it('lets a withdrawal win over a stale record for the same person', () => {
    const stale: TimeLayerMember = {
      userId: 'max',
      name: 'Max G.',
      sharing: 'details',
    };
    const withdrawn: TimeLayerMember = { ...stale, sharing: 'none' };

    expect(
      timeLayerDays([day('max', '2026-03-04', 480)], [stale, withdrawn])
    ).toEqual([]);
    expect(
      timeLayerDays([day('max', '2026-03-04', 480)], [withdrawn, stale])
    ).toEqual([]);
  });
});
