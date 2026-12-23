import { formatLocale, interfaceLanguage } from '@app/lib/i18n';
import { utc } from '@date-fns/utc';
import { format, parseISO } from 'date-fns';

/** Calendar dates from the overview are already local `YYYY-MM-DD`. Treat them
 *  as UTC so `date-fns` never applies a second viewer time zone. */
export const OVERVIEW_TZ = utc;

export function parseOverviewDate(date: string): Date {
  return utc(parseISO(`${date}T00:00:00Z`));
}

export function formatOverviewDate(date: Date): string {
  return format(date, 'yyyy-MM-dd', { in: OVERVIEW_TZ });
}

/** `date` as people read it: `pattern` in English, `options` elsewhere. */
export function overviewDateText(
  date: string,
  pattern: string,
  options: Intl.DateTimeFormatOptions
): string {
  const day = parseOverviewDate(date);
  if (interfaceLanguage() === 'en') {
    return format(day, pattern, { in: OVERVIEW_TZ });
  }
  return new Intl.DateTimeFormat(formatLocale(), {
    ...options,
    timeZone: 'UTC',
  }).format(day);
}
