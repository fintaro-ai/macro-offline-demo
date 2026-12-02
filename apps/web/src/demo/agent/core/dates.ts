/**
 * Dates as people say them in German and English: heute, morgen, Freitag,
 * "in 3 Tagen", next week, 12.12., 2026-12-12. Pure: the caller passes "now".
 */

const DAY_MS = 86_400_000;

const WEEKDAYS: Record<string, number> = {
  sonntag: 0,
  sunday: 0,
  montag: 1,
  monday: 1,
  dienstag: 2,
  tuesday: 2,
  mittwoch: 3,
  wednesday: 3,
  donnerstag: 4,
  thursday: 4,
  freitag: 5,
  friday: 5,
  samstag: 6,
  sonnabend: 6,
  saturday: 6,
};

const RELATIVE_DAYS: Record<string, number> = {
  heute: 0,
  today: 0,
  morgen: 1,
  tomorrow: 1,
  uebermorgen: 2,
};

export type DateMatch = {
  /** Local midnight of the day meant. */
  date: Date;
  /** The words that named it, as found in the normalized text. */
  matched: string;
};

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

function validDate(year: number, month: number, day: number): Date | undefined {
  const date = new Date(year, month - 1, day);
  const same = date.getMonth() === month - 1 && date.getDate() === day;
  return same ? date : undefined;
}

/**
 * The first date named in `text`, which must be normalized (`normalizeText`
 * in `matcher.ts`: lower case, umlauts written out). A weekday means its next
 * occurrence, never today.
 */
export function findDate(text: string, now: Date): DateMatch | undefined {
  const today = startOfDay(now);

  const iso = /\b(\d{4})-(\d{1,2})-(\d{1,2})\b/.exec(text);
  if (iso) {
    const date = validDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));
    if (date) return { date, matched: iso[0] };
  }

  // 12.12.2026, 12.12. and 12.12: a day without a year is the next such day.
  const dotted = /\b(\d{1,2})\.(\d{1,2})\.?(\d{4})?(?!\d)/.exec(text);
  if (dotted) {
    const year = dotted[3] ? Number(dotted[3]) : today.getFullYear();
    let date = validDate(year, Number(dotted[2]), Number(dotted[1]));
    if (date && !dotted[3] && date < today) {
      date = validDate(year + 1, Number(dotted[2]), Number(dotted[1]));
    }
    if (date) return { date, matched: dotted[0] };
  }

  const inDays = /\bin (\d{1,3}) (tagen|tag|days|day)\b/.exec(text);
  if (inDays) {
    return { date: addDays(today, Number(inDays[1])), matched: inDays[0] };
  }

  const inWeeks = /\bin (\d{1,2}) (wochen|woche|weeks|week)\b/.exec(text);
  if (inWeeks) {
    return {
      date: addDays(today, Number(inWeeks[1]) * 7),
      matched: inWeeks[0],
    };
  }

  const nextWeek = /\b(naechste woche|next week)\b/.exec(text);
  if (nextWeek) return { date: addDays(today, 7), matched: nextWeek[0] };

  // "uebermorgen" contains "morgen": look for the longer word first.
  const relative =
    /\b(uebermorgen|day after tomorrow|heute|today|morgen|tomorrow)\b/.exec(
      text
    );
  if (relative) {
    const word = relative[0];
    const days = word === 'day after tomorrow' ? 2 : RELATIVE_DAYS[word];
    if (days !== undefined) {
      return { date: addDays(today, days), matched: word };
    }
  }

  const weekday = new RegExp(`\\b(${Object.keys(WEEKDAYS).join('|')})\\b`).exec(
    text
  );
  if (weekday) {
    const target = WEEKDAYS[weekday[0]];
    if (target !== undefined) {
      const ahead = (target - today.getDay() + 7) % 7 || 7;
      return { date: addDays(today, ahead), matched: weekday[0] };
    }
  }

  return undefined;
}

/** Whole days from `now`'s day to `date`'s day. */
export function daysFromToday(date: Date, now: Date): number {
  return Math.round(
    (startOfDay(date).getTime() - startOfDay(now).getTime()) / DAY_MS
  );
}

/** `2026-12-04`, in local time. */
export function isoDay(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/** A day written as `2026-12-04`, or undefined when it is not one. */
export function parseIsoDay(value: string): Date | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return undefined;
  return validDate(Number(match[1]), Number(match[2]), Number(match[3]));
}
