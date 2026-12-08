import { createContext, useContext } from 'solid-js';

/** How the workplace lays out its screens: one, two side by side, or free windows. */
export type Anordnung = 'fokus' | 'duo' | 'frei';

/** The workplace's current layout, for pages that adapt to a narrower window. */
export const WorkplaceLayoutContext = createContext<() => Anordnung>(
  (): Anordnung => 'fokus'
);

export function useWorkplaceLayout() {
  return useContext(WorkplaceLayoutContext);
}

/** Other parts of the app announce a new layout with this event. */
export const ANORDNUNG_EVENT = 'ws-anordnung';

/** Where this device remembers its layout (a per-viewer convenience). */
export const ANORDNUNG_STORAGE_KEY = 'ws-anordnung';

/**
 * Switches the workplace's layout from anywhere (onboarding's way of working:
 * "both" → `duo` with the chat as second screen). Remembered on this device.
 */
export function setWorkspaceLayout(modus: Anordnung, zweiter?: string) {
  try {
    const saved = JSON.parse(
      localStorage.getItem(ANORDNUNG_STORAGE_KEY) ?? '{}'
    ) as Record<string, unknown> | null;
    localStorage.setItem(
      ANORDNUNG_STORAGE_KEY,
      JSON.stringify({
        weitere: [],
        pos: {},
        ...saved,
        modus,
        ...(zweiter ? { zweiter } : {}),
      })
    );
  } catch {
    // Without storage the layout still changes for this visit.
  }
  window.dispatchEvent(
    new CustomEvent(ANORDNUNG_EVENT, { detail: { modus, zweiter } })
  );
}
