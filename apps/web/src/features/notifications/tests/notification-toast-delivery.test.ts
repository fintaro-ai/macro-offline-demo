import type { SplitManager } from '@components/app/split-layout/layoutManager';
import { createRoot } from 'solid-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createNotificationSource } from '../notification-source';
import { maybeShowNotificationToast } from '../notification-toast';
import type { UnifiedNotification } from '../types';

const mocks = vi.hoisted(() => ({
  custom: vi.fn(),
  reconnectCallbacks: new Set<() => void>(),
  graphqlPatchCallback: undefined as
    | ((patch: Record<string, unknown>) => void)
    | undefined,
  notificationsQuery: {} as Record<string, unknown>,
}));

vi.mock('@core/component/Toast/Toast', () => ({
  toast: { custom: mocks.custom },
}));
vi.mock('../notification-navigation', () => ({ openNotification: vi.fn() }));
vi.mock('../notification-platform', () => ({
  toPlatformNotificationData: vi.fn(async () => ({
    title: 'Ada',
    options: { body: 'Hi' },
  })),
}));
vi.mock('../notification-resolvers', () => ({
  DefaultDocumentNameResolver: vi.fn(),
  DefaultUserNameResolver: vi.fn(),
  DefaultUserAvatarResolver: vi.fn(),
}));
vi.mock('@queries/client', () => ({
  queryClient: { getQueryData: () => undefined },
}));
vi.mock('@queries/notification/graphql/active-notification-ids', () => ({
  ActiveNotificationIdsTimeoutError: class extends Error {},
  fetchActiveNotificationIds: vi.fn(async () => []),
}));
vi.mock('@queries/notification/notification-soup', () => ({
  updateSoupForNotification: vi.fn(),
}));
vi.mock('@queries/notification/user-notifications', () => ({
  useMarkNotificationsAsDoneMutation: () => ({ mutateAsync: vi.fn() }),
  useMarkNotificationsAsSeenMutation: () => ({ mutateAsync: vi.fn() }),
  useUserNotificationsQuery: () => mocks.notificationsQuery,
}));
vi.mock('@queries/notification/unsubscribes', () => ({
  useMuteItemMutation: () => ({ mutateAsync: vi.fn() }),
  useUnmuteItemMutation: () => ({ mutateAsync: vi.fn() }),
}));
vi.mock('@queries/auth/account-scope', () => ({
  currentQueryAccount: () => ({
    userId: 'macro|viewer@example.com',
    session: 1,
  }),
  isCurrentQueryAccount: () => true,
  queryAccountSessionPending: () => false,
}));
vi.mock('@service-storage/graphql-soup', () => ({
  mapGraphqlNotification: (notification: UnifiedNotification) => notification,
  subscribeGraphqlSoupReconnected: vi.fn((listener: () => void) => {
    mocks.reconnectCallbacks.add(listener);
    return () => mocks.reconnectCallbacks.delete(listener);
  }),
}));
vi.mock('@service-storage/graphql-soup-websocket', () => ({
  subscribeToGraphqlNotificationPatches: vi.fn(
    (callback: (patch: Record<string, unknown>) => void) => {
      mocks.graphqlPatchCallback = callback;
      return () => {
        mocks.graphqlPatchCallback = undefined;
      };
    }
  ),
}));
vi.mock('../queries/muted-entities-query', () => ({
  createMutedEntitiesQuery: () => ({ isPending: false, data: [] }),
}));

const USER = 'macro|viewer@example.com';

function row(id: string): UnifiedNotification {
  return {
    id,
    entity_id: 'channel-1',
    entity_type: 'channel',
    created_at: '2026-11-20T12:00:00.000Z',
    updated_at: '2026-11-20T12:00:00.000Z',
    viewed_at: null,
    state: 'unseen',
    sent: true,
    notification_event_type: 'channel_message_send',
    notification_metadata: { tag: 'channel_message_send', content: {} },
  } as unknown as UnifiedNotification;
}

describe('toast delivery through the notification source', () => {
  beforeEach(() => {
    localStorage.clear();
    mocks.custom.mockClear();
    mocks.reconnectCallbacks.clear();
  });

  function mount() {
    // jsdom reports no focus; pretend this is the active tab.
    vi.spyOn(document, 'hasFocus').mockReturnValue(true);
    return createRoot((dispose) => {
      createNotificationSource((notification) => {
        void maybeShowNotificationToast(notification, {} as SplitManager, {
          userId: USER,
          mutedEntities: [],
        });
      });
      return dispose;
    });
  }

  it('toasts a live notification', async () => {
    mocks.notificationsQuery = {
      data: [],
      refetch: vi.fn(),
      isLoading: false,
      isStarted: true,
    };
    const dispose = mount();
    try {
      mocks.graphqlPatchCallback?.({
        __typename: 'GraphqlNewNotification',
        notification: row('live'),
      });
      await vi.waitFor(() => expect(mocks.custom).toHaveBeenCalledOnce());
    } finally {
      dispose();
    }
  });

  it('does not toast rows replayed after a reconnect', async () => {
    const rows = [row('existing')];
    const refetch = vi.fn(async () => {
      rows.push(row('missed'));
    });
    mocks.notificationsQuery = {
      data: rows,
      refetch,
      isLoading: false,
      isStarted: true,
    };
    const dispose = mount();
    try {
      for (const listener of [...mocks.reconnectCallbacks]) listener();
      await vi.waitFor(() => expect(refetch).toHaveBeenCalled());
      await new Promise((resolve) => setTimeout(resolve, 10));
      expect(mocks.custom).not.toHaveBeenCalled();
    } finally {
      dispose();
    }
  });
});
