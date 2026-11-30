import type { DatabaseSyncSource } from '@service-cognition/generated/schemas/databaseSyncSource';
import { match } from 'ts-pattern';

/** One string per source, so a database's syncs can tell which sources it already mirrors. */
export function syncSourceKey(source: DatabaseSyncSource): string {
  return match(source)
    .with({ kind: 'granola_meetings' }, () => 'granola')
    .with(
      { kind: 'notion_data_source' },
      (notion) => `notion:${notion.dataSourceId}`
    )
    .exhaustive();
}

export { formatTimeAgo } from '@app/lib/i18n/relative-time';
