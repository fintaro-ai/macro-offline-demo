import { createContext, useContext } from 'solid-js';
import { z } from 'zod';
import { type ScreenId, screenById } from '../core/nav';

/** How the workplace lays out its screens: one, two side by side, or free windows. */
export type Anordnung = 'fokus' | 'duo' | 'frei';

/** The workplace's layout: the mode, the duo's second screen, the free windows and where they stand. */
export type WorkplaceLayout = {
  modus: Anordnung;
  zweiter?: ScreenId;
  weitere: ScreenId[];
  pos: Record<string, { x: number; y: number }>;
};

/** The workplace's current layout, for pages that adapt to a narrower window. */
export const WorkplaceLayoutContext = createContext<() => Anordnung>(
  (): Anordnung => 'fokus'
);

export function useWorkplaceLayout() {
  return useContext(WorkplaceLayoutContext);
}

/**
 * Layout news on the window: a wish from anywhere (`wunsch`, onboarding's way
 * of working), or a layout a workplace saved (`gesichert`), which every other
 * workplace of the page (the sidebar's) takes over.
 */
export const ANORDNUNG_EVENT = 'ws-anordnung';

export type AnordnungEvent =
  | { art: 'wunsch'; modus: Anordnung; zweiter?: ScreenId }
  | { art: 'gesichert'; persona: string; layout: WorkplaceLayout };

/** Where this device remembers a person's layout (a per-viewer convenience). */
const ANORDNUNG_STORAGE_PREFIX = 'ws-anordnung:';

const SCREEN_ID = z.custom<ScreenId>(
  (value) => typeof value === 'string' && screenById(value) !== undefined
);

const STORED_LAYOUT = z.object({
  modus: z.enum(['fokus', 'duo', 'frei']),
  zweiter: SCREEN_ID.optional().catch(undefined),
  weitere: z.array(SCREEN_ID).catch([]),
  pos: z
    .record(z.string(), z.object({ x: z.number(), y: z.number() }))
    .catch({}),
});

/** The person's saved layout on this device, or null without a valid one. */
export function readSavedLayout(personaId: string): WorkplaceLayout | null {
  try {
    const raw = localStorage.getItem(ANORDNUNG_STORAGE_PREFIX + personaId);
    if (raw === null) return null;
    const parsed = STORED_LAYOUT.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function writeSavedLayout(personaId: string, layout: WorkplaceLayout) {
  try {
    localStorage.setItem(
      ANORDNUNG_STORAGE_PREFIX + personaId,
      JSON.stringify(layout)
    );
  } catch {
    // Remembering the layout is a convenience; it still applies for this visit.
  }
}

export function announceLayout(detail: AnordnungEvent) {
  window.dispatchEvent(new CustomEvent(ANORDNUNG_EVENT, { detail }));
}

/**
 * Switches the workplace's layout from anywhere (onboarding's way of working:
 * "both" → `duo` with the chat as second screen). The workplace saves it for
 * the signed-in person on this device.
 */
export function setWorkspaceLayout(modus: Anordnung, zweiter?: ScreenId) {
  announceLayout({ art: 'wunsch', modus, zweiter });
}
