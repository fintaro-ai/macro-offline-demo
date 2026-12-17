import { cleanup, render, screen } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AvailabilityStatus } from '../core/status';

const flag = vi.hoisted(() => ({ enabled: false }));
const query = vi.hoisted(() => ({
  isPending: false,
  data: [] as AvailabilityStatus[],
  enabledWith: [] as boolean[],
}));

vi.mock('@app/lib/analytics/posthog', () => ({
  useFeatureFlag: () => () => ({ enabled: flag.enabled }),
}));

vi.mock('@queries/availability/availability', () => ({
  useAvailabilityQuery: (enabled: () => boolean) => {
    query.enabledWith.push(enabled());
    return query;
  },
}));

import { UserAvailability } from './UserAvailability';

/** A status that ends `inMs` from now, so a test can wait it out. */
function endingIn(inMs: number, note?: string): AvailabilityStatus {
  return {
    userId: 'miriam',
    kind: 'focus',
    until: new Date(Date.now() + inMs).toISOString(),
    note,
  };
}

function show(): void {
  render(() => <UserAvailability userId="miriam" />);
}

beforeEach(() => {
  flag.enabled = true;
  query.isPending = false;
  query.data = [];
  query.enabledWith = [];
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('UserAvailability', () => {
  it('draws nothing and reads nothing while the flag is off', () => {
    flag.enabled = false;
    query.data = [endingIn(60_000)];

    show();

    expect(screen.queryByRole('img')).toBeNull();
    expect(query.enabledWith).toEqual([false]);
  });

  it('draws the status with the note and the time it ends', () => {
    query.data = [endingIn(60_000, 'Release branch')];

    show();

    const dot = screen.getByRole('img');
    expect(dot.getAttribute('data-availability')).toBe('focus');
    expect(dot.getAttribute('aria-label')).toContain('Release branch');
    expect(query.enabledWith).toEqual([true]);
  });

  it('draws nothing for a status that has already run out', () => {
    query.data = [endingIn(-60_000)];

    show();

    expect(screen.queryByRole('img')).toBeNull();
  });

  it('drops the status the moment it runs out, without a refetch', () => {
    vi.useFakeTimers();
    query.data = [endingIn(1_000)];

    show();
    expect(screen.getByRole('img')).toBeTruthy();

    vi.advanceTimersByTime(1_100);

    expect(screen.queryByRole('img')).toBeNull();
  });

  it('keeps a status the cache still holds when a poll fails', () => {
    // The query reports an error but keeps its data: the dot must stay.
    query.data = [endingIn(60_000)];
    Object.assign(query, { isError: true, isSuccess: false });

    show();

    expect(screen.getByRole('img')).toBeTruthy();
  });

  it('draws nothing for a person who has no status', () => {
    query.data = [{ ...endingIn(60_000), userId: 'someone-else' }];

    show();

    expect(screen.queryByRole('img')).toBeNull();
  });
});
