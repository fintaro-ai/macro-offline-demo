/**
 * The running page's choice of what the demo shows, and what the demo
 * controls do to it. One signal for the choice and one for the saved sets;
 * every change is stored at once. Imports no app module, so app patches can
 * read it (`./access.ts`) from anywhere.
 *
 * The signals are made on first use: the module's top level declares and
 * runs nothing, so a product build that imports `./access.ts` behind a
 * folded `DEMO_MODE` keeps none of it.
 */
import { type Accessor, createSignal, type Setter } from 'solid-js';
import { flushUrlState } from '../url-state/notify';
import {
  bootChoice,
  type DemoChoice,
  type DemoCustomSet,
  hiddenOf,
  type KitDemoChoice,
  kitChoice,
  manualChoice,
  matchingPreset,
  ORIGINAL_CHOICE,
  readCustomSets,
  reloadParts,
  writeChoice,
  writeCustomSets,
} from './choice';
import { isDemoPartId, partShownIn, shownIn, withPartShown } from './parts';
import { sameHidden } from './presets';

type Signals = {
  choice: Accessor<DemoChoice>;
  setChoice: Setter<DemoChoice>;
  sets: Accessor<readonly DemoCustomSet[]>;
  setSets: Setter<readonly DemoCustomSet[]>;
  reloadPending: Accessor<boolean>;
  setReloadPending: Setter<boolean>;
};

let signals: Signals | undefined;

function state(): Signals {
  if (signals) return signals;
  const [choice, setChoice] = createSignal<DemoChoice>(bootChoice());
  const [sets, setSets] = createSignal<readonly DemoCustomSet[]>(
    readCustomSets()
  );
  const [reloadPending, setReloadPending] = createSignal(false);
  signals = {
    choice,
    setChoice,
    sets,
    setSets,
    reloadPending,
    setReloadPending,
  };
  return signals;
}

/** The current choice (reactive). */
export function demoChoice(): DemoChoice {
  return state().choice();
}

/** The presenter's saved sets (reactive). */
export function demoCustomSets(): readonly DemoCustomSet[] {
  return state().sets();
}

/** Whether the page is about to reload to apply a part (reactive). */
export function demoReloadPending(): boolean {
  return state().reloadPending();
}

/** Set in sessionStorage before a reload the demo controls asked for. */
export const DEMO_SETTINGS_REOPEN_KEY = 'macro-demo:settings-reopen';

/**
 * The tab of the demo controls a switch was changed on: Options (Tailor the
 * demo) or the overview's Modules section. A reload reopens that tab.
 */
export type DemoSettingsTab = 'overview' | 'options';

let reopened = false;
let reopenedTab: DemoSettingsTab = 'options';
/** The tab the next reload reopens, set by the switch that caused it. */
let switchedOn: DemoSettingsTab = 'options';

/**
 * Whether the demo controls asked for the reload this page came from; the
 * first call takes the mark, so only one place reopens them.
 */
export function takeDemoSettingsReopen(): boolean {
  try {
    const mark = sessionStorage.getItem(DEMO_SETTINGS_REOPEN_KEY);
    if (mark === null) return false;
    sessionStorage.removeItem(DEMO_SETTINGS_REOPEN_KEY);
    reopenedTab = mark === 'overview' ? 'overview' : 'options';
  } catch {
    return false;
  }
  reopened = true;
  return true;
}

/** The section opens its switches again when the controls were reopened. */
export function demoSettingsReopened(): boolean {
  return reopened && reopenedTab === 'options';
}

/** The tab a reopen after a reload shows: where the switch was changed. */
export function demoSettingsReopenTab(): DemoSettingsTab {
  return reopenedTab;
}

/** Long enough for the switch to show its new state before the page goes. */
export const RELOAD_DELAY_MS = 450;

let reloadPage = (reopenControls: boolean): void => {
  try {
    // The controls reopen after the reload when they were open before it.
    if (reopenControls) {
      sessionStorage.setItem(
        DEMO_SETTINGS_REOPEN_KEY,
        switchedOn === 'overview' ? 'overview' : '1'
      );
    }
  } catch {
    // Without storage the controls simply stay closed.
  }
  // The address carries the state the reload applies (`../url-state/`).
  flushUrlState();
  location.reload();
};
let reloadTimer: ReturnType<typeof setTimeout> | undefined;

/**
 * Reloads the page, as a part that is read once per page does; the controls
 * open again after it when `reopenControls` says so. For switches that live
 * beside the parts (desktop tabs, `../desktop-tabs/state.ts`).
 */
export function reloadDemoPage(reopenControls: boolean): void {
  reloadPage(reopenControls);
}

/** Tests replace the reload; returns a function that restores it. */
export function setDemoSettingsReloader(
  reload: (reopenControls: boolean) => void
): () => void {
  const previous = reloadPage;
  reloadPage = reload;
  return () => {
    reloadPage = previous;
  };
}

/** Whether the page runs with other boot-time parts than the choice asks for. */
function bootStale(): boolean {
  return !sameHidden(
    reloadParts(bootChoice().hidden),
    reloadParts(demoChoice().hidden)
  );
}

/**
 * Feature flags and the live agent are decided once per page: a change
 * among those parts reloads, once. Whether the controls were open is read
 * at the change: leaving a hidden route closes the phone sheet before the
 * reload.
 */
function reloadWhenBootPartsChanged(): void {
  clearTimeout(reloadTimer);
  const stale = bootStale();
  state().setReloadPending(stale);
  if (!stale) return;
  const reopenControls = controlsOpen();
  reloadTimer = setTimeout(() => {
    if (bootStale()) reloadPage(reopenControls);
  }, RELOAD_DELAY_MS);
}

function controlsOpen(): boolean {
  try {
    return document.querySelector('[data-demo-panel]') !== null;
  } catch {
    return false;
  }
}

/** The first segment of the hash route: `#/mail/x` gives `mail`. */
function hashArea(): string | undefined {
  try {
    const [, first] = location.hash.replace(/^#/, '').split(/[/?]/);
    return first || undefined;
  } catch {
    return undefined;
  }
}

/** A route of a part that was just hidden shows the start page instead. */
function leaveHiddenRoute(hidden: readonly string[]): void {
  const area = hashArea();
  if (area && !shownIn(hidden, 'routes', area)) location.hash = '#/home';
}

function commit(next: DemoChoice, from: DemoSettingsTab = 'options'): void {
  if (next === demoChoice()) return;
  switchedOn = from;
  writeChoice(next);
  state().setChoice(next);
  reloadWhenBootPartsChanged();
  leaveHiddenRoute(next.hidden);
}

/**
 * Shows or hides one part, by hand, from the tab `from` of the demo controls
 * (a reload the part needs reopens that tab).
 */
export function setDemoPartShown(
  id: string,
  shown: boolean,
  from: DemoSettingsTab = 'options'
): void {
  if (!isDemoPartId(id)) return;
  const current = demoChoice();
  if (partShownIn(current.hidden, id) === shown) return;
  const hidden = withPartShown(current.hidden, id, shown);
  commit(manualChoice(current, hidden, demoCustomSets()), from);
}

/** Applies a built-in preset or a saved set, by hand. Unknown ids do nothing. */
export function applyDemoPreset(id: string): boolean {
  const hidden = hiddenOf(id, demoCustomSets());
  if (!hidden) return false;
  commit(manualChoice(demoChoice(), hidden, demoCustomSets(), id));
  return true;
}

/** Back to the original app; a Branding Studio kit may choose again. */
export function resetDemoChoice(from: DemoSettingsTab = 'options'): void {
  commit({ ...ORIGINAL_CHOICE, kit: demoChoice().kit }, from);
}

/** An applied Branding Studio kit: its choice applies unless one was made by hand. */
export function followDemoKit(kit: { id: string; demo?: KitDemoChoice }): void {
  commit(kitChoice(demoChoice(), kit, demoCustomSets()));
}

function storeSets(next: readonly DemoCustomSet[]): void {
  writeCustomSets(next);
  state().setSets(next);
}

/** Saves the current choice under a name; returns the new set's id. */
export function saveDemoCustomSet(name: string): string | undefined {
  const trimmed = name.trim();
  if (!trimmed) return undefined;
  const set: DemoCustomSet = {
    id: `set-${crypto.randomUUID()}`,
    name: trimmed,
    hidden: [...demoChoice().hidden],
  };
  storeSets([...demoCustomSets(), set]);
  commit({ ...demoChoice(), preset: set.id });
  return set.id;
}

export function renameDemoCustomSet(id: string, name: string): boolean {
  const trimmed = name.trim();
  if (!trimmed || !demoCustomSets().some((set) => set.id === id)) return false;
  storeSets(
    demoCustomSets().map((set) =>
      set.id === id ? { ...set, name: trimmed } : set
    )
  );
  return true;
}

/** Deletes a saved set; the choice itself stays as it is. */
export function deleteDemoCustomSet(id: string): void {
  if (!demoCustomSets().some((set) => set.id === id)) return;
  storeSets(demoCustomSets().filter((set) => set.id !== id));
  const current = demoChoice();
  if (current.preset === id) {
    commit({
      ...current,
      preset: matchingPreset(current.hidden, demoCustomSets()),
    });
  }
}
