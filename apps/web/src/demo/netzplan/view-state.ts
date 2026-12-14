/**
 * Which of the Netzplan's two views a viewer last chose: the map ("Karte")
 * or the list ("Liste"). A per-viewer convenience under the demo's storage
 * prefix, cleared with the shell's state (`ui/state.ts`). Without a choice a
 * phone opens the list, which reads better on a narrow screen, and wider
 * screens the map.
 */
import { DEMO_STORAGE_PREFIX } from '../store/meta';

export type NetzplanView = 'map' | 'list';

export const NETZPLAN_VIEW_KEY = `${DEMO_STORAGE_PREFIX}netzplan-view`;

/** What a stored value says; anything else is the layout's default. */
export function parseNetzplanView(
  raw: string | null,
  phone: boolean
): NetzplanView {
  if (raw === 'map' || raw === 'list') return raw;
  return phone ? 'list' : 'map';
}

export function readNetzplanView(phone: boolean): NetzplanView {
  try {
    return parseNetzplanView(localStorage.getItem(NETZPLAN_VIEW_KEY), phone);
  } catch {
    return parseNetzplanView(null, phone);
  }
}

export function writeNetzplanView(view: NetzplanView): void {
  try {
    localStorage.setItem(NETZPLAN_VIEW_KEY, view);
  } catch {
    // Without storage the choice holds for this page only.
  }
}

/** Forgets the choice (the shell's reset). */
export function clearNetzplanView(): void {
  try {
    localStorage.removeItem(NETZPLAN_VIEW_KEY);
  } catch {
    // Nothing stored, nothing to clear.
  }
}
