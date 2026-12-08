import { formatLocale, t } from '@app/lib/i18n';

const MINUTE_MS = 60_000;

/** "just now", "5 min ago", "3 h ago", else the date (the original's `wann`). */
export function when(iso: string, now = Date.now()): string {
  const d = new Date(iso);
  const minutes = (now - d.getTime()) / MINUTE_MS;
  if (minutes < 1) return t('workspaceBrain.justNow');
  if (minutes < 60)
    return t('workspaceBrain.minutesAgo', { count: Math.round(minutes) });
  if (minutes < 60 * 24)
    return t('workspaceBrain.hoursAgo', { count: Math.round(minutes / 60) });
  return new Intl.DateTimeFormat(formatLocale(), {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(d);
}
