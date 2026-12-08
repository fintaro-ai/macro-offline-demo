import { formatLocale, t } from '@app/lib/i18n';

/** "just now", "5 min ago", "3 hr ago", else the date, in the interface language. */
export function sinceText(iso: string, now = Date.now()): string {
  const date = new Date(iso);
  const minutes = (now - date.getTime()) / 60_000;
  if (minutes < 1) return t('workspaceWork.justNow');
  const relative = new Intl.RelativeTimeFormat(formatLocale(), {
    style: 'short',
  });
  if (minutes < 60) return relative.format(-Math.round(minutes), 'minute');
  if (minutes < 60 * 24) {
    return relative.format(-Math.round(minutes / 60), 'hour');
  }
  return new Intl.DateTimeFormat(formatLocale(), {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
}

/** A clock time (`14:05`) in the interface language. */
export function clockText(iso: string): string {
  return new Intl.DateTimeFormat(formatLocale(), {
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));
}

/** A short date and time, as the workshop's trial run shows it. */
export function dateTimeText(iso: string): string {
  return new Intl.DateTimeFormat(formatLocale(), {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date(iso));
}

/** A date, as the workshop's skill set shows when an entry was accepted. */
export function dateText(iso: string): string {
  return new Intl.DateTimeFormat(formatLocale(), {
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
  }).format(new Date(iso));
}
