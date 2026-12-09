/**
 * The cursor overlay's state: where each agent's cursor or selection is,
 * as anchors the drawing layer asks for again as the page scrolls and
 * reflows. No DOM here; adapters get the `PresenceOverlay` face of it.
 */
import type { OverlayAnchor, PresenceOverlay } from './types';

export type PlacedAnchor = { agentId: string; anchor: OverlayAnchor };

export type OverlayStore = {
  /** The face adapters and the session use. */
  overlay: PresenceOverlay;
  /** The anchors now, in the order agents first placed them. */
  list(): readonly PlacedAnchor[];
  subscribe(listener: () => void): () => void;
  clear(): void;
};

export function createOverlayStore(): OverlayStore {
  let placed = new Map<string, OverlayAnchor>();
  let snapshot: readonly PlacedAnchor[] = [];
  const listeners = new Set<() => void>();

  const change = () => {
    snapshot = [...placed].map(([agentId, anchor]) => ({ agentId, anchor }));
    for (const listener of [...listeners]) listener();
  };

  return {
    overlay: {
      place(agentId, anchor) {
        if (anchor) {
          placed.set(agentId, anchor);
        } else if (!placed.delete(agentId)) {
          return;
        }
        change();
      },
    },
    list: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    clear() {
      if (placed.size === 0) return;
      placed = new Map();
      change();
    },
  };
}
