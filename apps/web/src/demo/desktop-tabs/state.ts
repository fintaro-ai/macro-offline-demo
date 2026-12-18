/**
 * The demo controls' switch for desktop tabs: the choice shown (reactive),
 * stored at once, and the reload that applies it (the mode is decided once
 * per page, `./active.ts`). Imports no app module; the signal is made on
 * first use.
 */
import { type Accessor, createSignal, type Setter } from 'solid-js';
import { RELOAD_DELAY_MS, reloadDemoPage } from '../settings/state';
import { flushUrlState } from '../url-state/notify';
import { demoDesktopTabsBooted } from './active';
import { writeDesktopTabsRequested } from './request';

type Signals = { on: Accessor<boolean>; setOn: Setter<boolean> };

let signals: Signals | undefined;
let reloadTimer: ReturnType<typeof setTimeout> | undefined;

function state(): Signals {
  if (signals) return signals;
  const [on, setOn] = createSignal(demoDesktopTabsBooted());
  signals = { on, setOn };
  return signals;
}

/** What the switch shows: the page's mode, or the one a reload will apply. */
export function demoDesktopTabsRequested(): boolean {
  return state().on();
}

/** Whether the page waits to reload into another mode. */
export function demoDesktopTabsReloading(): boolean {
  return state().on() !== demoDesktopTabsBooted();
}

/**
 * Switches the mode for this viewer: stored and shown at once, applied by one
 * reload, which a switch back before it cancels. The controls reopen after
 * it when they were open.
 */
export function setDemoDesktopTabs(on: boolean, reopenControls: boolean): void {
  // The page's own mode is read before the choice is written over it.
  const { setOn } = state();
  writeDesktopTabsRequested(on);
  setOn(on);
  // The address names the mode the reload applies (`../url-state/`).
  flushUrlState();
  clearTimeout(reloadTimer);
  if (!demoDesktopTabsReloading()) return;
  reloadTimer = setTimeout(() => {
    if (demoDesktopTabsReloading()) reloadDemoPage(reopenControls);
  }, RELOAD_DELAY_MS);
}
