import { describe, expect, it } from 'vitest';
import {
  type AvailabilityStatus,
  activeKind,
  activeStatus,
  moodOf,
  reachOf,
  rings,
  statusesByUser,
  toneOf,
} from './status';

const NOW = new Date('2026-05-12T12:30:00.000Z');

function status(
  userId: string,
  kind: AvailabilityStatus['kind'],
  until?: string
): AvailabilityStatus {
  return { userId, kind, until: until ?? null };
}

describe('activeKind', () => {
  it('reads nobody as free', () => {
    expect(activeKind(undefined, NOW)).toBe('free');
  });

  it('keeps a status with no end', () => {
    expect(activeKind(status('a', 'dnd'), NOW)).toBe('dnd');
  });

  it('keeps a status whose end is still ahead', () => {
    expect(
      activeKind(status('a', 'focus', '2026-05-12T13:00:00.000Z'), NOW)
    ).toBe('focus');
  });

  // Rule 1: a status left standing for days is worse than none.
  it('drops a status whose end has passed', () => {
    expect(
      activeKind(status('a', 'break', '2026-05-12T12:00:00.000Z'), NOW)
    ).toBe('free');
  });

  it('drops a status that ends exactly now', () => {
    expect(activeKind(status('a', 'break', NOW.toISOString()), NOW)).toBe(
      'free'
    );
  });

  it('ignores an end it cannot read', () => {
    expect(activeKind(status('a', 'focus', 'later'), NOW)).toBe('focus');
  });

  // Rule 3: someone sitting in a call is plainly there.
  it('reads anyone in a room as free', () => {
    expect(activeKind(status('a', 'dnd'), NOW, { inRoom: true })).toBe('free');
  });
});

describe('activeStatus', () => {
  it('returns the status itself while it stands', () => {
    const current = status('a', 'focus', '2026-05-12T13:00:00.000Z');
    expect(activeStatus(current, NOW)).toBe(current);
  });

  it('returns nothing once it has ended or the person is in a room', () => {
    expect(
      activeStatus(status('a', 'focus', '2026-05-12T12:00:00.000Z'), NOW)
    ).toBe(undefined);
    expect(activeStatus(status('a', 'focus'), NOW, { inRoom: true })).toBe(
      undefined
    );
  });
});

describe('rings', () => {
  // Rule 2: the status decides the noise, never the delivery.
  it('rings for a free person', () => {
    expect(rings('free')).toBe(true);
  });

  it('lets a mention through focus and holds the rest', () => {
    expect(rings('focus', { mentionsThem: true })).toBe(true);
    expect(rings('focus')).toBe(false);
  });

  it('rings for nothing on a break or under do not disturb', () => {
    expect(rings('break', { mentionsThem: true })).toBe(false);
    expect(rings('dnd', { mentionsThem: true })).toBe(false);
  });
});

describe('reachOf and toneOf', () => {
  it('maps each kind once', () => {
    expect(reachOf('free')).toBe('open');
    expect(reachOf('focus')).toBe('quiet');
    expect(reachOf('break')).toBe('closed');
    expect(reachOf('dnd')).toBe('closed');
    expect(toneOf('free')).toBe('success');
    expect(toneOf('focus')).toBe('accent');
    expect(toneOf('break')).toBe('warning');
    expect(toneOf('dnd')).toBe('failure');
  });
});

describe('moodOf', () => {
  const statuses = statusesByUser([
    status('focused', 'focus'),
    status('eating', 'break', '2026-05-12T13:00:00.000Z'),
    status('quiet', 'dnd'),
  ]);

  it('counts an unlisted person as open', () => {
    const mood = moodOf(['nobody-knows'], statuses, NOW);
    expect(mood).toEqual({ people: 1, open: 1, reach: 'open' });
  });

  it('is open while anyone is', () => {
    const mood = moodOf(['focused', 'free-person'], statuses, NOW);
    expect(mood.open).toBe(1);
    expect(mood.reach).toBe('open');
  });

  it('falls back to quiet when the openest is in focus', () => {
    const mood = moodOf(['focused', 'quiet'], statuses, NOW);
    expect(mood).toEqual({ people: 2, open: 0, reach: 'quiet' });
  });

  it('is closed only when every one of them is', () => {
    const mood = moodOf(['eating', 'quiet'], statuses, NOW);
    expect(mood).toEqual({ people: 2, open: 0, reach: 'closed' });
  });

  it('counts a person in the room as open, whatever they set', () => {
    const mood = moodOf(['eating', 'quiet'], statuses, NOW, {
      inRoomUserIds: ['quiet'],
    });
    expect(mood).toEqual({ people: 2, open: 1, reach: 'open' });
  });

  it('reads an empty group as open', () => {
    expect(moodOf([], statuses, NOW)).toEqual({
      people: 0,
      open: 0,
      reach: 'open',
    });
  });
});

describe('statusesByUser', () => {
  it('keeps the last status of each person', () => {
    const byUser = statusesByUser([
      status('a', 'focus'),
      status('b', 'dnd'),
      status('a', 'break'),
    ]);
    expect(byUser.get('a')?.kind).toBe('break');
    expect(byUser.size).toBe(2);
  });
});
