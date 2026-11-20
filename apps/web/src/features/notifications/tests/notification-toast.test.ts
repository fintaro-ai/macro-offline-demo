import type { SplitManager } from '@components/app/split-layout/layoutManager';
import { queryClient } from '@queries/client';
import { notificationKeys } from '@queries/notification/keys';
import type { UserUnsubscribe } from '@service-notification/generated/schemas';
import { createRoot } from 'solid-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { openNotification } from '../notification-navigation';
import {
  createNotificationToastSetting,
  maybeShowNotificationToast,
  readNotificationToastEnabled,
} from '../notification-toast';
import type { UnifiedNotification } from '../types';

const mocks = vi.hoisted(() => ({ custom: vi.fn() }));

vi.mock('@core/component/Toast/Toast', () => ({
  toast: { custom: mocks.custom },
}));

vi.mock('../notification-navigation', () => ({ openNotification: vi.fn() }));

vi.mock('../notification-platform', () => ({
  toPlatformNotificationData: vi.fn(async () => ({
    title: 'Ada <general>',
    options: { body: 'Hello there' },
  })),
}));

vi.mock('../notification-resolvers', () => ({
  DefaultDocumentNameResolver: vi.fn(),
  DefaultUserNameResolver: vi.fn(),
  DefaultUserAvatarResolver: vi.fn(),
}));

const USER = 'macro|viewer@example.com';
const SETTINGS_KEY = `macro:notification-toast:${encodeURIComponent(USER)}`;
const SOUNDS_KEY = `macro:notification-sounds:${encodeURIComponent(USER)}`;
const layout = {} as SplitManager;

function incoming(
  tag = 'channel_message_send',
  overrides: Partial<UnifiedNotification> = {}
): UnifiedNotification {
  return {
    id: 'n-1',
    entity_id: 'channel-1',
    entity_type: 'channel',
    created_at: '2026-11-20T12:00:00Z',
    updated_at: '2026-11-20T12:00:00Z',
    viewed_at: null,
    state: 'unseen',
    sent: true,
    notification_event_type: tag,
    notification_metadata: { tag, content: {} },
    ...overrides,
  } as unknown as UnifiedNotification;
}

function env(
  overrides: Partial<Parameters<typeof maybeShowNotificationToast>[2]> = {}
) {
  return {
    userId: USER,
    mutedEntities: [] as UserUnsubscribe[],
    tabIsActive: () => true,
    now: () => new Date('2026-11-20T12:00:00'),
    ...overrides,
  };
}

beforeEach(() => {
  localStorage.clear();
  mocks.custom.mockClear();
  vi.mocked(openNotification).mockClear();
  queryClient.clear();
});

describe('notification toast', () => {
  it('is on by default and shows title, body and an Open action', async () => {
    expect(readNotificationToastEnabled(USER)).toBe(true);
    const shown = await maybeShowNotificationToast(incoming(), layout, env());
    expect(shown).toBe(true);
    expect(mocks.custom).toHaveBeenCalledOnce();
    const config = mocks.custom.mock.calls[0]![0];
    expect(config.title).toBe('Ada <general>');
    expect(config.content()).toBe('Hello there');
    config.actions[0].onClick();
    expect(openNotification).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'n-1' }),
      layout,
      false,
      undefined,
      undefined,
      { source: 'in_app' }
    );
  });

  it('treats an unreadable saved value as on', () => {
    localStorage.setItem(SETTINGS_KEY, '{nope');
    expect(readNotificationToastEnabled(USER)).toBe(true);
  });

  it('saves the settings switch per person', () => {
    createRoot((dispose) => {
      const setting = createNotificationToastSetting(USER);
      expect(setting.enabled()).toBe(true);
      setting.setEnabled(false);
      expect(setting.enabled()).toBe(false);
      dispose();
    });
    expect(readNotificationToastEnabled(USER)).toBe(false);
    expect(readNotificationToastEnabled('macro|other@example.com')).toBe(true);
  });

  it('stays quiet when the person turned the switch off', async () => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ enabled: false }));
    expect(await maybeShowNotificationToast(incoming(), layout, env())).toBe(
      false
    );
    expect(mocks.custom).not.toHaveBeenCalled();
  });

  it('keeps the switch per person', async () => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ enabled: false }));
    const other = env({ userId: 'macro|other@example.com' });
    expect(await maybeShowNotificationToast(incoming(), layout, other)).toBe(
      true
    );
  });

  it('stays quiet in a hidden or unfocused tab', async () => {
    const hidden = env({ tabIsActive: () => false });
    expect(await maybeShowNotificationToast(incoming(), layout, hidden)).toBe(
      false
    );
    expect(mocks.custom).not.toHaveBeenCalled();
  });

  it('stays quiet for a disabled notification type', async () => {
    queryClient.setQueryData(notificationKeys.preferences.queryKey, {
      disabled_types: ['channel_message_send'],
    });
    expect(await maybeShowNotificationToast(incoming(), layout, env())).toBe(
      false
    );
    expect(
      await maybeShowNotificationToast(
        incoming('channel_mention'),
        layout,
        env()
      )
    ).toBe(true);
  });

  it('stays quiet for a muted or snoozed entity but not an expired snooze', async () => {
    const muted = { item_id: 'channel-1', item_type: 'channel' };
    const quiet = (mutedEntities: UserUnsubscribe[]) =>
      maybeShowNotificationToast(incoming(), layout, env({ mutedEntities }));
    expect(await quiet([muted] as UserUnsubscribe[])).toBe(false);
    const future = new Date(Date.now() + 3_600_000).toISOString();
    expect(
      await quiet([{ ...muted, snoozed_until: future }] as UserUnsubscribe[])
    ).toBe(false);
    const past = new Date(Date.now() - 3_600_000).toISOString();
    expect(
      await quiet([{ ...muted, snoozed_until: past }] as UserUnsubscribe[])
    ).toBe(true);
  });

  it('lets only a direct mention through a mentions-only channel', async () => {
    const mentionsOnly = [
      { item_id: 'channel-1', item_type: 'channel', mentions_only: true },
    ] as UserUnsubscribe[];
    const opts = env({ mutedEntities: mentionsOnly });
    expect(await maybeShowNotificationToast(incoming(), layout, opts)).toBe(
      false
    );
    expect(
      await maybeShowNotificationToast(
        incoming('channel_mention'),
        layout,
        opts
      )
    ).toBe(true);
  });

  it('stays quiet during quiet hours', async () => {
    localStorage.setItem(
      SOUNDS_KEY,
      JSON.stringify({
        quietHours: {
          enabled: true,
          startMinutes: 22 * 60,
          endMinutes: 8 * 60,
          days: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'],
          timeZone: 'UTC',
        },
      })
    );
    const night = env({ now: () => new Date('2026-11-20T23:30:00Z') });
    expect(await maybeShowNotificationToast(incoming(), layout, night)).toBe(
      false
    );
    const noon = env({ now: () => new Date('2026-11-20T12:00:00Z') });
    expect(await maybeShowNotificationToast(incoming(), layout, noon)).toBe(
      true
    );
  });

  it.each([
    'document_mention',
    'routine_run_finished',
    'computer_setup',
    'call_started',
    'github_pr_comment',
  ])('never toasts %s', async (tag) => {
    expect(await maybeShowNotificationToast(incoming(tag), layout, env())).toBe(
      false
    );
  });

  it('ignores notifications that are not unseen', async () => {
    const seen = incoming('channel_message_send', { state: 'seen' });
    expect(await maybeShowNotificationToast(seen, layout, env())).toBe(false);
  });
});
