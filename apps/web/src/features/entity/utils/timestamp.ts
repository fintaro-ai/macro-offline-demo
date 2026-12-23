import { formatLocale, interfaceLanguage, t } from '@app/lib/i18n';
import { type DateValue, formatTime } from '@core/util/date';
import {
  differenceInDays,
  differenceInHours,
  differenceInMilliseconds,
  differenceInMinutes,
  differenceInMonths,
  differenceInWeeks,
  differenceInYears,
  format,
  isSameYear,
  isToday,
  isYesterday,
  toDate,
} from 'date-fns';

/** `value` in the interface locale, built per call so a changed system time
 * zone or interface language shows. */
const localText = (value: Date, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(formatLocale(), options)
    .format(value)
    // Intl puts narrow spaces around times; plain ones read the same.
    .replace(/[\u2009\u202f]/g, ' ');

/** The day alone: "Jan 27" this year, "1/27/24" before; "27. Jan." and "27.1.24" in German. */
function shortDay(date: DateValue, now: Date): string {
  const sameYear = isSameYear(date, now);
  if (interfaceLanguage() === 'en') {
    return format(date, sameYear ? 'MMM d' : 'M/d/yy');
  }
  return localText(
    toDate(date),
    sameYear
      ? { month: 'short', day: 'numeric' }
      : { year: '2-digit', month: 'numeric', day: 'numeric' }
  );
}

/**
 * Formats a timestamp into a human-readable string.
 * - Today: Shows time (e.g., "2:30 PM")
 * - Same year: Shows month and day (e.g., "Jan 27")
 * - Older: Shows full date (e.g., "1/27/24")
 * Written for the interface locale: "14:30", "27. Jan." and "27.1.24" in German.
 */
export function formatTimestamp(date: DateValue): string {
  const value = toDate(date);
  if (Number.isNaN(value.getTime())) return 'Invalid Date';
  if (isToday(value)) {
    return localText(value, { hour: 'numeric', minute: '2-digit' });
  }

  if (isSameYear(value, new Date())) {
    return localText(value, { month: 'short', day: 'numeric' });
  }

  return localText(value, {
    year: '2-digit',
    month: 'numeric',
    day: 'numeric',
  });
}

/**
 * Formats a timestamp into a relative human-readable string.
 * - Under 60 minutes: "X minutes ago"
 * - Under 24 hours: "X hours ago"
 * - Yesterday: "3:45pm yesterday"
 * - Older: Shows date (e.g., "Jan 27" or "1/27/24")
 * Follows the interface language: "vor 5 Minuten", "gestern um 15:45".
 */
export function formatRelativeTimestamp(
  date: DateValue,
  options?: { condensed?: boolean }
): string {
  const now = new Date();
  const condensed = options?.condensed ?? false;

  const minutesAgo = differenceInMinutes(now, date);

  if (minutesAgo < 1) {
    return t('dateLabels.justNow');
  }

  if (minutesAgo < 60) {
    return t(
      condensed ? 'dateLabels.minutesAgoShort' : 'dateLabels.minutesAgo',
      {
        count: minutesAgo,
      }
    );
  }

  const hoursAgo = differenceInHours(now, date);

  if (hoursAgo < 24) {
    return t(condensed ? 'dateLabels.hoursAgoShort' : 'dateLabels.hoursAgo', {
      count: hoursAgo,
    });
  }

  if (isYesterday(date)) {
    if (condensed) return t('dateLabels.yesterdayShort');
    const time =
      interfaceLanguage() === 'en' ? format(date, 'h:mma') : formatTime(date);
    return t('dateLabels.timeYesterday', { time });
  }

  return shortDay(date, now);
}

/**
 * The shortest relative age for dense rows: `now`, `5m`, `17h`, `8d`, `3w`,
 * `1mo`, `2y`. An unparseable value is returned as is.
 */
export function formatCompactRelativeTimestamp(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;

  const now = new Date();
  const ageMs = Math.max(0, differenceInMilliseconds(now, date));
  const seconds = Math.floor(ageMs / 1000);
  if (seconds < 60) return 'now';

  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;

  const days = differenceInDays(now, date);
  if (days < 7) return `${Math.max(1, days)}d`;

  const weeks = differenceInWeeks(now, date);
  if (weeks < 5) return `${Math.max(1, weeks)}w`;

  const months = differenceInMonths(now, date);
  if (months < 12) return `${Math.max(1, months)}mo`;

  return `${Math.max(1, differenceInYears(now, date))}y`;
}

/**
 * Formats a date + time in a single concise line, e.g. "Apr 15, 2:30 PM" or
 * "1/27/24, 2:30 PM". Used when a row needs both pieces (e.g. routine
 * next-run times). "15. Apr., 14:30" in German.
 */
export function formatDateAndTime(date: DateValue): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  const timeLabel =
    interfaceLanguage() === 'en' ? format(d, 'h:mm a') : formatTime(d);
  return `${shortDay(d, new Date())}, ${timeLabel}`;
}
