/**
 * Notices when the visitor takes over: a real click, key, scroll or touch
 * while the agent works. The agent's own events are synthetic (untrusted)
 * and its own controls are marked, so neither counts.
 */
import { AGENT_UI_ATTRIBUTE } from './targets';

const TAKEOVER_EVENTS = ['pointerdown', 'keydown', 'wheel', 'touchstart'];

/** Keys that are held with others and say nothing by themselves. */
const MODIFIER_KEYS = ['Shift', 'Control', 'Alt', 'Meta', 'CapsLock'];

function fromAgentUi(event: Event): boolean {
  return event
    .composedPath()
    .some(
      (node) => node instanceof Element && node.hasAttribute(AGENT_UI_ATTRIBUTE)
    );
}

/** Calls `onTakeover` for each real input outside the agent's UI; returns the unsubscribe. */
export function watchTakeover(onTakeover: () => void): () => void {
  const listening = new AbortController();

  const handle = (event: Event) => {
    if (!event.isTrusted || fromAgentUi(event)) return;
    if (event instanceof KeyboardEvent && MODIFIER_KEYS.includes(event.key)) {
      return;
    }
    onTakeover();
  };

  for (const type of TAKEOVER_EVENTS) {
    window.addEventListener(type, handle, {
      capture: true,
      passive: true,
      signal: listening.signal,
    });
  }
  return () => listening.abort();
}
