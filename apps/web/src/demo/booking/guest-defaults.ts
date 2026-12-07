/**
 * How a booking page opens before the guest chooses anything.
 *
 * Zone: Macro uses the browser's zone. The demo is set in Austria, so a
 * guest link opens in Vienna time even on a computer set to UTC; the guest
 * can still choose another zone, and slots keep their instant. A booking simulator frame
 * (`?demo-sim` with `?demo-tz`) stands for a guest's device in that zone,
 * which `frame-env.ts` makes the browser's zone, so it keeps it.
 *
 * Week: Macro's month grid starts on Sunday; the demo's starts on Monday,
 * as calendars in Austria and Germany do, in either language.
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

/** The month grid's first weekday (0 Sunday, 1 Monday). */
export function guestWeekStart(demo: boolean = DEMO_MODE): 0 | 1 {
  return demo ? 1 : 0;
}
