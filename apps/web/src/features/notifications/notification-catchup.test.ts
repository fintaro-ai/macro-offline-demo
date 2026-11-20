import { describe, expect, it } from 'vitest';
import {
  NOTIFICATION_CATCH_UP_LIMIT,
  unseenNotificationsSince,
} from './notification-catchup';
import type { UnifiedNotification } from './types';

function row(
  id: string,
  state: UnifiedNotification['state'] = 'unseen'
): UnifiedNotification {
  return {
    id,
    entity_id: 'channel-1',
    entity_type: 'channel',
    created_at: '2026-11-16T00:00:00.000Z',
    state,
    notification_event_type: 'channel_mention',
    notification_metadata: {} as UnifiedNotification['notification_metadata'],
    sent: true,
    updated_at: '2026-11-16T00:00:00.000Z',
    viewed_at: null,
  };
}

describe('unseenNotificationsSince', () => {
  it('returns unseen rows that were not in the pre-refetch snapshot', () => {
    const missed = row('missed');
    const existing = row('existing');
    expect(
      unseenNotificationsSince(new Set(['existing']), [
        missed,
        existing,
        row('seen', 'seen'),
      ])
    ).toEqual({ notifications: [missed], truncated: false });
  });

  it('stops after the catch-up limit so a long gap does not fan out', () => {
    const next = Array.from(
      { length: NOTIFICATION_CATCH_UP_LIMIT + 5 },
      (_, index) => row(`n-${index}`)
    );
    const arrived = unseenNotificationsSince(new Set(), next);
    expect(arrived.notifications).toHaveLength(NOTIFICATION_CATCH_UP_LIMIT);
    expect(arrived.truncated).toBe(true);
    expect(arrived.notifications[0]?.id).toBe('n-0');
  });

  it('does not flag a gap that is exactly the catch-up limit', () => {
    const next = Array.from({ length: NOTIFICATION_CATCH_UP_LIMIT }, (_, i) =>
      row(`n-${i}`)
    );
    const arrived = unseenNotificationsSince(new Set(), next);
    expect(arrived.notifications).toHaveLength(NOTIFICATION_CATCH_UP_LIMIT);
    expect(arrived.truncated).toBe(false);
  });
});
