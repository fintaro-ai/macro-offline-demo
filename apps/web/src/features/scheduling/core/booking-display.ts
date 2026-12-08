/** How a booking's zone, day and time span read on the guest's pages. */

/** `GMT+1`, `GMT-5`, `GMT+5:30`: the zone's offset from UTC at `at`. */
export function zoneOffset(
  timeZone: string,
  locale: string,
  at: Date = new Date()
): string {
  try {
    return (
      new Intl.DateTimeFormat(locale, { timeZone, timeZoneName: 'shortOffset' })
        .formatToParts(at)
        .find((part) => part.type === 'timeZoneName')?.value ?? ''
    );
  } catch {
    return '';
  }
}

/** `Europe/Vienna (GMT+1)`: the zone's name with the offset a guest compares. */
export function zoneLabel(
  timeZone: string,
  locale: string,
  at: Date = new Date()
): string {
  const name = timeZone.replaceAll('_', ' ');
  const offset = zoneOffset(timeZone, locale, at);
  return offset ? `${name} (${offset})` : name;
}

/** `Wednesday, December 9`: a calendar day (`YYYY-MM-DD`) without a year or a zone shift. */
export function formatDayHeading(day: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    timeZone: 'UTC',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date(`${day}T00:00:00Z`));
}

/** `09:00–09:30` (or `9:00 AM – 9:30 AM`): when a booking starts and ends. */
export function formatTimeRange(
  startsAt: string,
  endsAt: string,
  options: {
    timeZone: string;
    locale: string;
    hourCycle?: 'h12' | 'h23';
  }
): string {
  const format = new Intl.DateTimeFormat(options.locale, {
    timeZone: options.timeZone,
    hour: options.hourCycle === 'h23' ? '2-digit' : 'numeric',
    minute: '2-digit',
    hourCycle: options.hourCycle,
  });
  return `${format.format(new Date(startsAt))}–${format.format(new Date(endsAt))}`;
}

/** The minutes between two instants, rounded to a whole minute. */
export function minutesBetween(startsAt: string, endsAt: string): number {
  return Math.round(
    (new Date(endsAt).getTime() - new Date(startsAt).getTime()) / 60_000
  );
}
