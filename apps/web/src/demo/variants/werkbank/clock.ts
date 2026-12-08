/**
 * The menu line's clock: the weekday, the day and the time in the interface
 * language's own format. Pure; the shell ticks it once a minute.
 */

/** The clock's text for `date` in `locale` (`Di., 8. Dez. 14:05`). */
export function formatClock(
  date: Date,
  locale: string,
  timeZone?: string
): string {
  const day = new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone,
  }).format(date);
  const time = new Intl.DateTimeFormat(locale, {
    hour: '2-digit',
    minute: '2-digit',
    timeZone,
  }).format(date);
  return `${day}  ${time}`;
}

/** Milliseconds until the next full minute after `now`, at least 1000. */
export function untilNextMinute(now: number): number {
  const rest = 60_000 - (now % 60_000);
  return Math.max(1000, rest);
}
