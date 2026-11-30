import { quietHoursMute } from '@app/features/notification-sounds/core/quiet-hours';
import { readNotificationSoundSettings } from '@app/features/notification-sounds/primitives/sound-settings';
import { makePersistedState } from '@app/lib/persistence';
import type { SplitManager } from '@components/app/split-layout/layoutManager';
import { toast } from '@core/component/Toast/Toast';
import { createUserScopedStorage } from '@core/util/userScopedStorage';
import {
  isMentionsOnlyItem,
  isMutedItem,
  muteItemForRef,
} from '@entity/utils/notification';
import BellIcon from '@icon/system/regular/bell.svg';
import { queryClient } from '@queries/client';
import { notificationKeys } from '@queries/notification/keys';
import type { UserUnsubscribe } from '@service-notification/generated/schemas';
import type { GetNotificationTypePreferencesResponse } from '@service-notification/generated/schemas/getNotificationTypePreferencesResponse';
import { createSignal } from 'solid-js';
import { GITHUB_EVENT_TYPES } from './github-event-types';
import { openNotification } from './notification-navigation';
import {
  type PlatformNotificationData,
  toPlatformNotificationData,
} from './notification-platform';
import {
  DefaultDocumentNameResolver,
  DefaultUserAvatarResolver,
  DefaultUserNameResolver,
} from './notification-resolvers';
import type { UnifiedNotification } from './types';

/**
 * In-app toast for a notification that arrives while the app is open.
 *
 * Only the live delivery path may call this: reconnect catch-up rows are
 * stale by definition and never toast. A toast replaces the OS popup for the
 * same notification in the tab that shows it (see `deliverNotification`).
 */

const TOAST_DURATION_MS = 6000;

/**
 * Events that never toast. Document mentions, routine runs and GitHub events
 * are not delivered as popups either; a computer setup notice has its own
 * toast; calls ring on their own.
 */
const NO_TOAST_EVENTS: ReadonlySet<string> = new Set([
  'document_mention',
  'routine_run_finished',
  'computer_setup',
  'call_started',
  ...GITHUB_EVENT_TYPES,
]);

/** Per person and per device, like notification sounds. */
const STORAGE = createUserScopedStorage('macro:notification-toast');

type NotificationToastSettings = { enabled: boolean };

/** On until the person turns it off. Anything unreadable falls back to on. */
function parseSettings(raw: string | null): NotificationToastSettings {
  try {
    const parsed: unknown = raw === null ? null : JSON.parse(raw);
    if (
      parsed !== null &&
      typeof parsed === 'object' &&
      'enabled' in parsed &&
      typeof parsed.enabled === 'boolean'
    ) {
      return { enabled: parsed.enabled };
    }
  } catch {
    // Fall through to the default.
  }
  return { enabled: true };
}

/** Read fresh so a change made in another tab applies to the next toast. */
export function readNotificationToastEnabled(userId: string): boolean {
  return parseSettings(STORAGE.read(userId)).enabled;
}

/** The switch on the settings page. */
export function createNotificationToastSetting(userId: string) {
  const [settings, setSettings] = makePersistedState(
    createSignal<NotificationToastSettings>({ enabled: true }),
    {
      storages: {
        restore: () => parseSettings(STORAGE.read(userId)),
        write: (value) => STORAGE.write(userId, JSON.stringify(value)),
      },
    }
  );
  return {
    enabled: () => settings().enabled,
    setEnabled: (enabled: boolean) => setSettings({ enabled }),
  };
}

export type NotificationToastEnvironment = {
  userId: string | undefined;
  /** Items the person muted or snoozed. */
  mutedEntities: readonly UserUnsubscribe[];
  /** The tab is on screen and the person is in this window. */
  tabIsActive: () => boolean;
  now: () => Date;
};

function defaultTabIsActive(): boolean {
  return document.visibilityState === 'visible' && document.hasFocus();
}

function disabledTypes(): readonly string[] {
  return (
    queryClient.getQueryData<GetNotificationTypePreferencesResponse>(
      notificationKeys.preferences.queryKey
    )?.disabled_types ?? []
  );
}

/**
 * Whether a live notification earns a toast. The server already withholds
 * disabled types and muted items; the client checks again for rows that were
 * in flight when the preference changed.
 */
export function shouldShowNotificationToast(
  notification: Pick<
    UnifiedNotification,
    'entity_id' | 'entity_type' | 'notification_metadata' | 'state'
  >,
  env: NotificationToastEnvironment
): boolean {
  const { userId } = env;
  if (!userId || notification.state !== 'unseen') return false;
  const tag = notification.notification_metadata.tag;
  if (NO_TOAST_EVENTS.has(tag)) return false;
  if (!readNotificationToastEnabled(userId)) return false;
  // Several tabs may be open; only the one the person is looking at toasts.
  if (!env.tabIsActive()) return false;
  if (disabledTypes().includes(tag)) return false;
  const item = muteItemForRef({
    id: notification.entity_id,
    type: notification.entity_type,
  });
  if (item) {
    if (isMutedItem(env.mutedEntities, item)) return false;
    if (
      tag !== 'channel_mention' &&
      isMentionsOnlyItem(env.mutedEntities, item)
    )
      return false;
  }
  if (
    quietHoursMute(
      tag,
      readNotificationSoundSettings(userId).quietHours,
      env.now()
    )
  ) {
    return false;
  }
  return true;
}

function showToast(data: PlatformNotificationData, open: () => void): void {
  toast.custom(
    {
      title: data.title,
      content: data.options?.body ? () => data.options?.body : undefined,
      icon: BellIcon,
      color: 'var(--color-accent)',
      actions: [{ label: 'Open', variant: 'accent', onClick: open }],
    },
    { duration: TOAST_DURATION_MS }
  );
}

/**
 * Shows the toast for a live notification when the person wants it. Resolves
 * to whether one was shown, so the caller can skip the OS popup.
 */
export async function maybeShowNotificationToast(
  notification: UnifiedNotification,
  layoutManager: SplitManager,
  env: Pick<NotificationToastEnvironment, 'userId' | 'mutedEntities'> &
    Partial<Pick<NotificationToastEnvironment, 'tabIsActive' | 'now'>>
): Promise<boolean> {
  if (
    !shouldShowNotificationToast(notification, {
      tabIsActive: defaultTabIsActive,
      now: () => new Date(),
      ...env,
    })
  ) {
    return false;
  }
  const data = await toPlatformNotificationData(
    notification,
    DefaultUserNameResolver,
    DefaultDocumentNameResolver,
    DefaultUserAvatarResolver
  );
  if (!data) return false;
  showToast(data, () => {
    openNotification(notification, layoutManager, false, undefined, undefined, {
      source: 'in_app',
    });
  });
  return true;
}
