/**
 * Free booking slots, as the scheduling service computes them: the
 * schedule's windows on a day (an exception replaces the weekly hours),
 * minus the hosts' busy times with the event's buffers, from the minimum
 * notice to the end of the booking window, up to the daily limit. A
 * round-robin slot needs one free host, every other mode all of them.
 * Pure functions over plain data, so they are tested without a store.
 */
import type {
  AvailabilitySchedule,
  EventType,
} from '@app/features/scheduling/core/types';
import {
  addDays,
  type DayNumber,
  knownTimeZone,
  localToUtcMs,
  minutesOf,
  parseIsoDate,
  timeOfMinutes,
  utcToLocal,
} from '../shared/time';

const MINUTE = 60_000;
const DAY = 86_400_000;

export type Busy = { start: number; end: number };

/** Busy times per host user id. */
export type HostBusy = Record<string, Busy[]>;

export type Slot = { startsAt: string; endsAt: string; hosts: string[] };

export type SlotQuery = {
  schedule: AvailabilitySchedule;
  eventType: Pick<
    EventType,
    | 'mode'
    | 'hosts'
    | 'durationMinutes'
    | 'beforeMinutes'
    | 'afterMinutes'
    | 'noticeMinutes'
    | 'horizonDays'
    | 'intervalMinutes'
    | 'dailyLimit'
  >;
  /** The guest's day (`yyyy-mm-dd`) in `guestTimeZone`. */
  date: string;
  guestTimeZone: string;
  nowMs: number;
  busy: HostBusy;
  /** Bookings of this event type already on a day of the schedule's zone. */
  bookedOn: (day: DayNumber) => number;
};

export function weekdaySunday0(day: DayNumber): number {
  const [year, month, date] = [
    Math.floor(day / 10_000),
    Math.floor(day / 100) % 100,
    day % 100,
  ];
  return new Date(Date.UTC(year, month - 1, date)).getUTCDay();
}

/** Windows (local minutes) a schedule offers on a day. */
export function windowsOn(
  schedule: AvailabilitySchedule,
  day: DayNumber
): [number, number][] {
  const override = schedule.overrides.find(
    (entry) => parseIsoDate(entry.date) === day
  );
  const source =
    override?.windows ??
    schedule.weekly.find((entry) => entry.day === weekdaySunday0(day))
      ?.windows ??
    [];
  return source.map((window) => [
    minutesOf(window.start),
    minutesOf(window.end),
  ]);
}

/** The hosts free for `[start, end)` with the event's buffers around it. */
export function freeHosts(
  query: Pick<SlotQuery, 'eventType' | 'busy'>,
  start: number,
  end: number
): string[] {
  const { eventType, busy } = query;
  const from = start - eventType.beforeMinutes * MINUTE;
  const to = end + eventType.afterMinutes * MINUTE;
  return eventType.hosts.filter(
    (host) =>
      !(busy[host] ?? []).some((entry) => entry.start < to && entry.end > from)
  );
}

/** Whether the event can take a booking when only `free` of its hosts are free. */
export function bookableWith(
  eventType: Pick<EventType, 'mode' | 'hosts'>,
  free: string[]
): boolean {
  if (!eventType.hosts.length) return false;
  return eventType.mode === 'roundRobin'
    ? free.length > 0
    : free.length === eventType.hosts.length;
}

export function freeSlots(query: SlotQuery): Slot[] {
  const { schedule, eventType } = query;
  const wanted = parseIsoDate(query.date);
  if (wanted === undefined) return [];
  const zone = knownTimeZone(schedule.timeZone);
  const guest = knownTimeZone(query.guestTimeZone);
  const earliest = query.nowMs + eventType.noticeMinutes * MINUTE;
  const latest = query.nowMs + eventType.horizonDays * DAY;
  const duration = eventType.durationMinutes * MINUTE;
  const step =
    Math.max(5, eventType.intervalMinutes || eventType.durationMinutes) *
    MINUTE;
  const slots: Slot[] = [];
  // The guest's day can start the day before or end the day after in the schedule's zone.
  for (const day of [addDays(wanted, -1), wanted, addDays(wanted, 1)]) {
    if (eventType.dailyLimit && query.bookedOn(day) >= eventType.dailyLimit)
      continue;
    for (const [startMinutes, endMinutes] of windowsOn(schedule, day)) {
      const windowStart = localToUtcMs(day, timeOfMinutes(startMinutes), zone);
      const windowEnd = localToUtcMs(day, timeOfMinutes(endMinutes), zone);
      for (
        let start = windowStart;
        start + duration <= windowEnd;
        start += step
      ) {
        const end = start + duration;
        if (start < earliest || start > latest) continue;
        if (utcToLocal(start, guest).day !== wanted) continue;
        const free = freeHosts(query, start, end);
        if (!bookableWith(eventType, free)) continue;
        slots.push({
          startsAt: new Date(start).toISOString(),
          endsAt: new Date(end).toISOString(),
          hosts: eventType.mode === 'roundRobin' ? free : eventType.hosts,
        });
      }
    }
  }
  return slots;
}

/**
 * The host a round-robin booking goes to: of the free hosts, the one with
 * the fewest bookings of the event so far, in the event's host order on a tie.
 */
export function roundRobinHost(
  free: string[],
  hosts: string[],
  load: (host: string) => number
): string | undefined {
  return [...free].sort(
    (a, b) => load(a) - load(b) || hosts.indexOf(a) - hosts.indexOf(b)
  )[0];
}
