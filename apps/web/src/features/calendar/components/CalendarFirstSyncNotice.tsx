import { t } from '@app/lib/i18n';

export function CalendarFirstSyncNotice() {
  return (
    <span role="status" class="text-xs text-ink-muted">
      {t('calendar.syncing')}
    </span>
  );
}
