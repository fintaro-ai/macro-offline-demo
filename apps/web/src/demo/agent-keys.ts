/**
 * Keys the live agent presses itself. The app's hotkeys ignore untrusted
 * key events (`useHotKeyRoot`), so a shortcut the agent shows on request
 * would do nothing; the agent marks its own key events here and the hotkey
 * root lets exactly those through, and only with `?demo-tools`.
 *
 * Import-free on purpose: `lib/core/hotkey/hotkeys.ts` loads it early.
 */
const agentKeyEvents = new WeakSet<Event>();

/** Marks a key event as the live agent's own and returns it. */
export function markAgentKey<Event_ extends Event>(event: Event_): Event_ {
  agentKeyEvents.add(event);
  return event;
}

/** Whether the live agent dispatched this key event. */
export function isAgentKey(event: Event): boolean {
  return agentKeyEvents.has(event);
}
