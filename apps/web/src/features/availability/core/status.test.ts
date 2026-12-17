import { describe, expect, it } from 'vitest';
import {
  type AvailabilityStatus,
  activeStatus,
  endsAt,
  parseAvailabilityKind,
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

describe('activeStatus', () => {
  it('reads nobody as nothing to show', () => {
    expect(activeStatus(undefined, NOW)).toBeUndefined();
  });

  it('reads a status of free as nothing to show', () => {
    expect(activeStatus(status('a', 'free'), NOW)).toBeUndefined();
  });

  it('keeps a status with no end', () => {
    expect(activeStatus(status('a', 'dnd'), NOW)?.kind).toBe('dnd');
  });

  it('keeps a status whose end is still ahead', () => {
    expect(
      activeStatus(status('a', 'focus', '2026-05-12T13:00:00.000Z'), NOW)?.kind
    ).toBe('focus');
  });

  // Rule 1: a status left standing for days is worse than none.
  it('drops a status whose end has passed', () => {
    expect(
      activeStatus(status('a', 'break', '2026-05-12T12:00:00.000Z'), NOW)
    ).toBeUndefined();
  });

  it('drops a status that ends exactly now', () => {
    expect(
      activeStatus(status('a', 'break', NOW.toISOString()), NOW)
    ).toBeUndefined();
  });

  it('keeps an end it cannot read, rather than dropping the status', () => {
    expect(activeStatus(status('a', 'focus', 'later'), NOW)?.kind).toBe(
      'focus'
    );
  });

  it('keeps the note and the end time it was given', () => {
    const focus: AvailabilityStatus = {
      userId: 'a',
      kind: 'focus',
      until: '2026-05-12T13:00:00.000Z',
      note: 'Release branch',
    };

    expect(activeStatus(focus, NOW)).toEqual(focus);
  });
});

describe('endsAt', () => {
  it('says when a status stops reading as itself', () => {
    expect(endsAt(status('a', 'focus', '2026-05-12T13:00:00.000Z'))).toBe(
      Date.parse('2026-05-12T13:00:00.000Z')
    );
  });

  it('says nothing for a status that stands until it is cleared', () => {
    expect(endsAt(status('a', 'dnd'))).toBeUndefined();
    expect(endsAt(undefined)).toBeUndefined();
  });

  it('says nothing for an end it cannot read', () => {
    expect(endsAt(status('a', 'focus', 'later'))).toBeUndefined();
  });
});

describe('toneOf', () => {
  it('gives each kind its own semantic token', () => {
    expect(toneOf('free')).toBe('success');
    expect(toneOf('focus')).toBe('warning');
    expect(toneOf('break')).toBe('muted');
    expect(toneOf('dnd')).toBe('failure');
  });

  it('never gives a kind the accent, which the unread dot owns', () => {
    for (const kind of ['free', 'focus', 'break', 'dnd'] as const) {
      expect(toneOf(kind)).not.toBe('accent');
    }
  });
});

describe('statusesByUser', () => {
  it('looks a person up by their id', () => {
    const byUser = statusesByUser([status('a', 'focus'), status('b', 'dnd')]);

    expect(byUser.get('a')?.kind).toBe('focus');
    expect(byUser.get('b')?.kind).toBe('dnd');
    expect(byUser.get('c')).toBeUndefined();
  });

  it('keeps the last of two rows for one person', () => {
    const byUser = statusesByUser([status('a', 'focus'), status('a', 'break')]);

    expect(byUser.size).toBe(1);
    expect(byUser.get('a')?.kind).toBe('break');
  });

  it('reads an empty list', () => {
    expect(statusesByUser([]).size).toBe(0);
  });
});

describe('parseAvailabilityKind', () => {
  it('reads every kind this build knows', () => {
    expect(parseAvailabilityKind('free')).toBe('free');
    expect(parseAvailabilityKind('focus')).toBe('focus');
    expect(parseAvailabilityKind('break')).toBe('break');
    expect(parseAvailabilityKind('dnd')).toBe('dnd');
  });

  it('answers nothing for a kind it does not know', () => {
    expect(parseAvailabilityKind('commuting')).toBeUndefined();
    expect(parseAvailabilityKind('')).toBeUndefined();
  });
});
