/**
 * Keeps the booking simulator's frames and the page around them on one
 * demo world (`runtime/world-bridge.ts`): a booking made in a frame reaches
 * the page and the other frames at once, and they refresh the scheduling
 * queries and the calendar, as the server's push would.
 *
 * It runs in the frames (`?demo-sim`, from `frame-env.ts`) and in the page
 * once the simulator opens, never in an ordinary tab, so two demo tabs stay
 * independent as before.
 */
import { startWorldBridge, type WorldBridge } from '../runtime/world-bridge';
import type { DemoStore } from '../store/store';

/** The frame parameter that turns the bridge on inside a simulator frame. */
export const SIMULATOR_FRAME_PARAM = 'demo-sim';

function channelName(store: DemoStore): string {
  return `macro-demo-booking:${store.locale}`;
}

/**
 * Starts the bridge for this document's store (once); `refresh` runs after
 * writes from another document were applied, debounced.
 */
export function startBookingBridge(
  store: DemoStore,
  refresh: () => void
): WorldBridge {
  return startWorldBridge(store, {
    channel: channelName(store),
    refresh: () => refresh(),
  });
}

/** Whether this document is a simulator frame. */
export function isSimulatorFrame(): boolean {
  if (typeof window === 'undefined' || window.parent === window) return false;
  return new URLSearchParams(location.search).has(SIMULATOR_FRAME_PARAM);
}
