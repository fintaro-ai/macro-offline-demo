/**
 * The booking links' history before the hand-written bookings: a quarter
 * of bookings by contacts of the demo's companies, so Insights shows
 * plausible totals, completion and no-show rates, busy weekdays and hours.
 * Deterministic: every choice comes from a hash of the booking's key.
 */
import { hashString } from '../../runtime/timing';

export type HistoryType = {
  key: string;
  durationMinutes: number;
  weight: number;
};

export type HistoryGuest = { name: string; email: string; company: string };

export type HistoryBooking = {
  key: string;
  type: string;
  guest: HistoryGuest;
  /** Weeks before the current week (negative), or 0 for the current one. */
  week: number;
  /** 1 = Monday … 5 = Friday. */
  weekday: number;
  start: string;
  status: 'confirmed' | 'cancelled';
  attendance: 'attended' | 'guestNoShow' | 'hostNoShow' | 'unknown';
  rescheduled: number;
};

const STARTS = [
  '09:00',
  '09:30',
  '10:00',
  '10:30',
  '11:00',
  '13:00',
  '13:30',
  '14:00',
  '14:30',
  '15:00',
  '15:30',
  '16:00',
];

function pick(seed: string, max: number): number {
  return hashString(seed) % max;
}

/**
 * Bookings over `weeks` past weeks (most recent last), between `perWeek[0]`
 * and `perWeek[1]` a week, never two at the same time or on a taken slot.
 * With `currentWeek` the running week follows; the caller keeps its days
 * that have passed.
 */
export function bookingHistory(options: {
  prefix: string;
  weeks: number;
  perWeek: [number, number];
  types: readonly HistoryType[];
  guests: readonly HistoryGuest[];
  /** Slots already used by hand-written bookings, as `week:weekday:start`. */
  taken?: ReadonlySet<string>;
  currentWeek?: boolean;
}): HistoryBooking[] {
  const { prefix, types, guests } = options;
  const totalWeight = types.reduce((sum, type) => sum + type.weight, 0);
  const used = new Set<string>();
  // A slot blocks its neighbours too, so 45-minute meetings never overlap.
  const block = (slot: string) => {
    const [week, weekday, ...time] = slot.split(':');
    const at = STARTS.indexOf(time.join(':'));
    used.add(slot);
    if (at > 0) used.add(`${week}:${weekday}:${STARTS[at - 1]}`);
    if (at >= 0 && at < STARTS.length - 1)
      used.add(`${week}:${weekday}:${STARTS[at + 1]}`);
  };
  for (const slot of options.taken ?? []) block(slot);
  const result: HistoryBooking[] = [];
  if (!types.length || !guests.length || totalWeight <= 0) return result;
  const lastWeek = options.currentWeek ? 0 : -1;
  for (let week = -options.weeks; week <= lastWeek; week++) {
    // Volume grows a little towards the present, as links get shared more.
    const [low, high] = options.perWeek;
    const growth = Math.round(((week + options.weeks) / options.weeks) * 2);
    const count =
      low + pick(`${prefix}:count:${week}`, high - low + 1) + growth;
    for (let index = 0; index < count; index++) {
      const key = `${prefix}:${week}:${index}`;
      let weekday = 1 + pick(`${key}:day`, 5);
      let start = STARTS[pick(`${key}:start`, STARTS.length)]!;
      // Fridays end at one.
      if (weekday === 5 && start >= '13:00')
        start = STARTS[pick(`${key}:fri`, 5)]!;
      for (
        let attempt = 0;
        used.has(`${week}:${weekday}:${start}`) && attempt < 12;
        attempt++
      ) {
        weekday = 1 + ((weekday + attempt) % 5);
        start =
          STARTS[
            (STARTS.indexOf(start) + 1) % (weekday === 5 ? 5 : STARTS.length)
          ]!;
      }
      if (used.has(`${week}:${weekday}:${start}`)) continue;
      block(`${week}:${weekday}:${start}`);
      const roll = pick(`${key}:type`, totalWeight);
      let below = 0;
      const type =
        types.find((entry) => {
          below += entry.weight;
          return roll < below;
        }) ?? types[0]!;
      const outcome = pick(`${key}:outcome`, 100);
      const cancelled = outcome < 9;
      result.push({
        key,
        type: type.key,
        guest: guests[pick(`${key}:guest`, guests.length)]!,
        week,
        weekday,
        start,
        status: cancelled ? 'cancelled' : 'confirmed',
        attendance: cancelled
          ? 'unknown'
          : outcome < 16
            ? 'guestNoShow'
            : outcome < 18
              ? 'hostNoShow'
              : 'attended',
        rescheduled: pick(`${key}:moved`, 100) < 12 ? 1 : 0,
      });
    }
  }
  return result;
}
