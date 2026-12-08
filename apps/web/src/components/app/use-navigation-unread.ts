import {
  MAIL_ROW_TYPES,
  unreadChatRows,
  unreadRows,
} from '@app/features/notifications-inbox/core/inbox-unread';
import {
  createNavigationUnread,
  type NavigationUnreadCounts,
} from '@app/features/notifications-inbox/queries/inbox-unread';
import { useFeatureFlag } from '@app/lib/analytics/posthog';
import {
  enableNavigationUnreadCounts,
  enablePasswords,
  enableUnifiedNotifications,
  isFeatureEnabled,
} from '@core/constant/featureFlags';
import { useUserId } from '@core/context/user';
import {
  getGraphqlSoupClient,
  subscribeGraphqlSoupReconnected,
} from '@service-storage/graphql-soup';
import { createMemo } from 'solid-js';
import { usePresenceUnread } from './use-presence-unread';

/** What a navigation section shows about unread notifications. */
export type NavigationUnread = {
  /** Whether the section holds anything unread: its dot. */
  has: (id: string) => boolean;
  /**
   * How many unread items the section's own view shows: the number beside
   * its dot. Undefined for a section that shows no number.
   */
  count: (id: string) => number | undefined;
};

/** Whether sections show their unread numbers beside their dots. */
const showsNumbers = () => isFeatureEnabled(enableNavigationUnreadCounts);

/** Where the navigation shows unread state. */
export type NavigationUnreadOptions = {
  /**
   * Home stands in for Notifications, as the mobile dock's bell does, so it
   * carries the number. Beside a Notifications section it keeps a dot: the
   * number would repeat the one next to it.
   */
  homeIsNotifications?: boolean;
};

type CountSection = (
  unread: NavigationUnreadCounts,
  options: { passwords: boolean }
) => number | undefined;

/**
 * What each section counts: the row count of the unread list its view
 * shows. Notifications lists inbox rows. Channels lists conversations and
 * Mail lists threads, which the server counts from those lists' own
 * filters; from a server that sends only inbox rows they fall back to the
 * rows of their kind. While the server cannot count Mail it has no count:
 * the inbox's mail rows are a different number, and showing them would make
 * the badge jump when the count returns.
 */
const COUNTED_SECTIONS: Record<string, CountSection> = {
  home: (unread, options) => unreadRows(unread.inbox, options),
  notifications: (unread, options) => unreadRows(unread.inbox, options),
  channels: (unread) => unread.channels ?? unreadChatRows(unread.inbox),
  mail: (unread, options) => {
    if (unread.mail === null) return undefined;
    return (
      unread.mail ??
      unreadRows(unread.inbox, { ...options, rowTypes: MAIL_ROW_TYPES })
    );
  },
};

const NOTHING_UNREAD: NavigationUnreadCounts = { inbox: [] };

/**
 * Unified notifications count each section's unread items from the server's
 * one navigation stream, so a dot and its number always agree. Numbers show
 * only while `enableNavigationUnreadCounts` is on.
 */
function useCountedUnread(options: NavigationUnreadOptions): NavigationUnread {
  const userId = useUserId();
  const passwordsFlag = useFeatureFlag(enablePasswords);
  const counts = createNavigationUnread({
    client: getGraphqlSoupClient,
    enabled: () => Boolean(userId()),
    onReconnected: subscribeGraphqlSoupReconnected,
  });

  const unread = (id: string): number | undefined => {
    const countRows = COUNTED_SECTIONS[id];
    if (!countRows) return undefined;
    return countRows(counts() ?? NOTHING_UNREAD, {
      passwords: !passwordsFlag().loading && passwordsFlag().enabled,
    });
  };

  return {
    has: (id) => (unread(id) ?? 0) > 0,
    count: (id) =>
      id === 'home' && !options.homeIsNotifications ? undefined : unread(id),
  };
}

/**
 * Unified notifications use counted sections for dots and opt-in numbers.
 * Legacy navigation uses presence dots.
 */
export function useNavigationUnread(
  options: NavigationUnreadOptions = {}
): NavigationUnread {
  const unified = useFeatureFlag(enableUnifiedNotifications);
  const mode = createMemo(() => {
    if (unified().loading) return 'undecided';
    return unified().enabled ? 'counted' : 'presence';
  });
  // Each source lives only while its mode holds, so a viewer never runs
  // both the navigation count stream and Home's presence query.
  const source = createMemo((): NavigationUnread | undefined => {
    if (mode() === 'undecided') return undefined;
    if (mode() === 'counted') return useCountedUnread(options);
    const has = usePresenceUnread();
    return { has, count: () => undefined };
  });

  return {
    has: (id) => source()?.has(id) ?? false,
    count: (id) => (showsNumbers() ? source()?.count(id) : undefined),
  };
}
