/**
 * With `demoCompactRecents` (offline demo with `?demo-tools`), whether the
 * single sidebar shows Recents at all: hidden while it has no
 * rows, unless the unread filter is on (it must stay to be turned off) or a
 * failed read offers Retry.
 */
export function recentsSectionShown(state: {
  rows: number;
  unreadOnly: boolean;
  failed: boolean;
}): boolean {
  return state.rows > 0 || state.unreadOnly || state.failed;
}
