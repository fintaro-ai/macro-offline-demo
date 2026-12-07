/**
 * How a booking page opens before the guest chooses anything.
 *
 * Zone: Macro uses the browser's zone. The demo is set in Austria, so a
 * guest link opens in Vienna time even on a computer set to UTC; the guest
 * can still choose another zone, and slots keep their instant. A booking simulator frame
 * (`?demo-sim` with `?demo-tz`) stands for a guest's device in that zone,
 * which `frame-env.ts` makes the browser's zone, so it keeps it.
 *
 * Week: Macro's month grid starts on Sunday (the next picker: the locale's
 * first day); the demo's starts on Monday, as calendars in Austria and
 * Germany do, in either language, in both pickers.
 *
 * Clock: Macro follows the locale (4:00 PM in English); the demo's public
 * booking pages use the 24-hour clock (16:00) in either language. The next
 * picker's 12/24 h switch still lets the guest change it.
 *
 * Import-free apart from the demo switch: core booking components read it.
 */
import { DEMO_MODE } from '../mode';

/** Where the demo world is: its people, schedules and guests. */
export const DEMO_GUEST_TIME_ZONE = 'Europe/Vienna';

/** `bridge.ts` SIMULATOR_FRAME_PARAM and `frame-env.ts` FRAME_TIME_ZONE_PARAM. */
const SIMULATOR_PARAMS = ['demo-sim', 'demo-tz'] as const;

export function inSimulatorZoneFrame(search: string): boolean {
  const params = new URLSearchParams(search);
  return SIMULATOR_PARAMS.every((param) => params.has(param));
}

/** The guest's first zone: Vienna in the demo, unless a simulator frame sets one. */
export function defaultGuestTimeZone(
  options: { demo?: boolean; search?: string; browserZone?: string } = {}
): string {
  const browserZone =
    options.browserZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (!(options.demo ?? DEMO_MODE)) return browserZone;
  const search =
    options.search ??
    (typeof window === 'undefined' ? '' : window.location.search);
  return inSimulatorZoneFrame(search) ? browserZone : DEMO_GUEST_TIME_ZONE;
}

/**
 * The month grid's first weekday (0 Sunday, 1 Monday): Monday in the demo,
 * otherwise what the picker would use (Sunday in the old picker, the
 * locale's in the next one).
 */
export function guestWeekStart(
  macroDefault: 0 | 1 = 0,
  demo: boolean = DEMO_MODE
): 0 | 1 {
  return demo ? 1 : macroDefault;
}

/**
 * Whether a booking page starts on a 12-hour clock: never in the demo
 * (16:00, not 4:00 PM, in either language), otherwise the locale's choice.
 */
export function guestTwelveHour(
  macroDefault: boolean,
  demo: boolean = DEMO_MODE
): boolean {
  return demo ? false : macroDefault;
}

/**
 * Spread into a booking page's time formatting: the 24-hour clock in the
 * demo, nothing outside it, so Macro keeps the locale's clock.
 */
export function guestHourCycle(
  demo: boolean = DEMO_MODE
): Pick<Intl.DateTimeFormatOptions, 'hourCycle'> {
  return demo ? { hourCycle: 'h23' } : {};
}
