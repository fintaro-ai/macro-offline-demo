/**
 * The demo shell's own small state: whether the visitor has chosen how to
 * start, which guide chapters they have seen, and whether the shell shows at
 * all. Kept in localStorage under the demo's prefix, so restarts and locale
 * switches keep it; the shell's own reset clears it, so the start dialog
 * greets the next visitor again.
 */
import { z } from 'zod';
import { clearViewPrefs } from '../gallery/view-state';
import { clearNetzplanView } from '../netzplan/view-state';
import { DEMO_STORAGE_PREFIX } from '../store/meta';
import { ONE_SHOT_KEYS, OWNED_KEYS } from '../url-state/params';

export const DEMO_SHELL_STORAGE_KEY = `${DEMO_STORAGE_PREFIX}shell`;

const shellStateSchema = z.object({
  /** The visitor chose how to start (or came through a start link). */
  started: z.boolean().catch(false),
  /** Guide chapter ids shown at least once. */
  guideSeen: z.array(z.string()).catch([]),
});

export type DemoShellState = z.infer<typeof shellStateSchema>;

const EMPTY_STATE: DemoShellState = { started: false, guideSeen: [] };

export function readShellState(): DemoShellState {
  try {
    const raw = localStorage.getItem(DEMO_SHELL_STORAGE_KEY);
    if (!raw) return { ...EMPTY_STATE };
    const parsed = shellStateSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : { ...EMPTY_STATE };
  } catch {
    return { ...EMPTY_STATE };
  }
}

export function writeShellState(patch: Partial<DemoShellState>): void {
  try {
    localStorage.setItem(
      DEMO_SHELL_STORAGE_KEY,
      JSON.stringify({ ...readShellState(), ...patch })
    );
  } catch {
    // Without storage the start dialog simply shows again next time.
  }
}

export function clearShellState(): void {
  try {
    localStorage.removeItem(DEMO_SHELL_STORAGE_KEY);
  } catch {
    // Nothing stored, nothing to clear.
  }
  // The card views' size and folds go with it: a reset demo opens on the default view.
  clearViewPrefs();
  // ... and the Netzplan's view, map or list.
  clearNetzplanView();
}

/**
 * The parameters that decide how the demo starts, which the start dialog
 * would otherwise cover: every state the address carries (`url-state/`:
 * the kit, colour mode, themes, language, parts, focus, logo, UI kit,
 * desktop tabs, workspace theme), every one-shot action (start, reset,
 * tour, live scene, dashboard builder) and the gallery and Netzplan routes.
 * A page whose address names any state was set up already. `?demo-tools`
 * alone is how a presenter opens the demo, so it still shows the dialog.
 */
export const START_PARAMS: readonly string[] = [
  ...OWNED_KEYS.filter((key) => key !== 'demo-tools'),
  ...ONE_SHOT_KEYS,
  'demo-gallery',
  'demo-map',
  'meeting-live',
];

/**
 * Whether this page was opened with a start already chosen (any of
 * `START_PARAMS`): a shared link or a
 * test, which the start dialog must not second-guess. The installer removes
 * those parameters before the app runs, so read the document's navigation
 * entry, which keeps the URL it was requested with.
 */
export function openedWithStartChoice(): boolean {
  const [entry] = performance.getEntriesByType('navigation');
  if (!entry) return false;
  try {
    const params = new URL(entry.name).searchParams;
    return START_PARAMS.some((param) => params.has(param));
  } catch {
    return false;
  }
}
