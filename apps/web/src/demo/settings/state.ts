/**
 * The running page's choice of what the demo shows, and what the demo
 * controls do to it. One signal for the choice and one for the saved sets;
 * every change is stored at once. Imports no app module, so app patches can
 * read it (`./access.ts`) from anywhere.
 */
import { createSignal } from 'solid-js';
import {
  bootChoice,
  type DemoChoice,
  type DemoCustomSet,
  flagParts,
  hiddenOf,
  type KitDemoChoice,
  kitChoice,
  manualChoice,
  matchingPreset,
  ORIGINAL_CHOICE,
  readCustomSets,
  writeChoice,
  writeCustomSets,
} from './choice';
import { isDemoPartId } from './parts';
import { sameHidden } from './presets';

const [choice, setChoice] = createSignal<DemoChoice>(bootChoice());
const [customSets, setCustomSets] = createSignal<readonly DemoCustomSet[]>(
  readCustomSets()
);

/** The current choice (reactive). */
export const demoChoice = choice;
/** The presenter's saved sets (reactive). */
export const demoCustomSets = customSets;

/** Set in sessionStorage before a reload the demo controls asked for. */
export const DEMO_SETTINGS_REOPEN_KEY = 'macro-demo:settings-reopen';

/** Long enough for the switch to show its new state before the page goes. */
const RELOAD_DELAY_MS = 450;

let reloadPage = (): void => {
  try {
    // The controls reopen after the reload when they were open before it.
    if (document.querySelector('[data-demo-panel]')) {
      sessionStorage.setItem(DEMO_SETTINGS_REOPEN_KEY, '1');
    }
  } catch {
    // Without storage the controls simply stay closed.
  }
  location.reload();
};
let reloadTimer: ReturnType<typeof setTimeout> | undefined;
const [reloadPending, setReloadPending] = createSignal(false);

/** Whether the page is about to reload to apply a feature flag (reactive). */
export const demoReloadPending = reloadPending;

/** Tests replace the reload; returns a function that restores it. */
export function setDemoSettingsReloader(reload: () => void): () => void {
  const previous = reloadPage;
  reloadPage = reload;
  return () => {
    reloadPage = previous;
  };
}

/** Whether the page runs with other feature flags than the choice asks for. */
function flagsStale(): boolean {
  return !sameHidden(flagParts(bootChoice().hidden), flagParts(choice().hidden));
}

/** Feature flags are read once per page: a change among them reloads, once. */
function reloadWhenFlagsChanged(): void {
  clearTimeout(reloadTimer);
  const stale = flagsStale();
  setReloadPending(stale);
  if (!stale) return;
  reloadTimer = setTimeout(() => {
    if (flagsStale()) reloadPage();
  }, RELOAD_DELAY_MS);
}

function commit(next: DemoChoice): void {
  if (next === choice()) return;
  writeChoice(next);
  setChoice(next);
  reloadWhenFlagsChanged();
}

/** Shows or hides one part, by hand. */
export function setDemoPartShown(id: string, shown: boolean): void {
  if (!isDemoPartId(id)) return;
  const current = choice();
  if (current.hidden.includes(id) !== shown) return;
  const hidden = shown
    ? current.hidden.filter((entry) => entry !== id)
    : [...current.hidden, id];
  commit(manualChoice(current, hidden, customSets()));
}

/** Applies a built-in preset or a saved set, by hand. Unknown ids do nothing. */
export function applyDemoPreset(id: string): boolean {
  const hidden = hiddenOf(id, customSets());
  if (!hidden) return false;
  commit(manualChoice(choice(), hidden, customSets(), id));
  return true;
}

/** Back to the original app; a Branding Studio kit may choose again. */
export function resetDemoChoice(): void {
  commit({ ...ORIGINAL_CHOICE, kit: choice().kit });
}

/** An applied Branding Studio kit: its choice applies unless one was made by hand. */
export function followDemoKit(kit: { id: string; demo?: KitDemoChoice }): void {
  commit(kitChoice(choice(), kit, customSets()));
}

function storeSets(next: readonly DemoCustomSet[]): void {
  writeCustomSets(next);
  setCustomSets(next);
}

/** Saves the current choice under a name; returns the new set's id. */
export function saveDemoCustomSet(name: string): string | undefined {
  const trimmed = name.trim();
  if (!trimmed) return undefined;
  const set: DemoCustomSet = {
    id: `set-${crypto.randomUUID()}`,
    name: trimmed,
    hidden: [...choice().hidden],
  };
  storeSets([...customSets(), set]);
  commit({ ...choice(), preset: set.id });
  return set.id;
}

export function renameDemoCustomSet(id: string, name: string): boolean {
  const trimmed = name.trim();
  if (!trimmed || !customSets().some((set) => set.id === id)) return false;
  storeSets(
    customSets().map((set) => (set.id === id ? { ...set, name: trimmed } : set))
  );
  return true;
}

/** Deletes a saved set; the choice itself stays as it is. */
export function deleteDemoCustomSet(id: string): void {
  if (!customSets().some((set) => set.id === id)) return;
  storeSets(customSets().filter((set) => set.id !== id));
  const current = choice();
  if (current.preset === id) {
    commit({
      ...current,
      preset: matchingPreset(current.hidden, customSets()),
    });
  }
}
