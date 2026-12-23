/**
 * The demo controls' switch for the workspace theme (the workspace shell,
 * `features/workspace-shell`): the choice shown (reactive), stored at once
 * under the shell's own key, and the reload that applies it (the shell is
 * decided once per page, `workspaceShellRequested()`). The signals are made
 * on first use.
 */
import {
  dropWorkspaceShellParam,
  normalizeWorkspaceShellName,
  WORKSPACE_SHELL_NAME_MAX_LENGTH,
  workspaceShellName,
  workspaceShellRequested,
  writeWorkspaceShellChoice,
} from '@app/features/workspace-shell/request';
import { type Accessor, createSignal, type Setter } from 'solid-js';
import { RELOAD_DELAY_MS, reloadDemoPage } from '../settings/state';
import { ORIGINAL_KIT_ID } from '../studio/engine/original';
import { flushUrlState } from '../url-state/notify';

export { WORKSPACE_SHELL_NAME_MAX_LENGTH };

type Signals = {
  on: Accessor<boolean>;
  setOn: Setter<boolean>;
  name: Accessor<string>;
  setName: Setter<string>;
};

let signals: Signals | undefined;
let reloadTimer: ReturnType<typeof setTimeout> | undefined;

/** What this page was loaded with, read once. */
const booted = {
  on: workspaceShellRequested(),
  name: workspaceShellName() ?? '',
};

function state(): Signals {
  if (signals) return signals;
  const [on, setOn] = createSignal(booted.on);
  const [name, setName] = createSignal(booted.name);
  signals = { on, setOn, name, setName };
  return signals;
}

/** What the switch shows: the page's theme, or the one a reload will apply. */
export function demoWorkspaceThemeRequested(): boolean {
  return state().on();
}

/** The wordmark name asked for; empty for the shell's default. */
export function demoWorkspaceThemeName(): string {
  return state().name();
}

/** Whether the page waits to reload into another theme or name. */
export function demoWorkspaceThemeReloading(): boolean {
  const { on, name } = state();
  if (on() !== booted.on) return true;
  return on() && name() !== booted.name;
}

/** Writes the choice shown into storage and the address. */
function persist(): void {
  const { on, name } = state();
  writeWorkspaceShellChoice(on(), name());
  // The address's value wins over the stored choice on the next load: it is
  // rewritten to the new one, or dropped where no URL sync runs.
  if (!flushUrlState()) dropWorkspaceShellParam();
  if (!on() && location.hash.startsWith('#/workspace')) {
    // The workspace pages exist only while the theme is on.
    history.replaceState(
      history.state,
      '',
      location.pathname + location.search
    );
  }
}

function apply(reopenControls: boolean): void {
  persist();
  clearTimeout(reloadTimer);
  if (!demoWorkspaceThemeReloading()) return;
  reloadTimer = setTimeout(() => {
    if (demoWorkspaceThemeReloading()) reloadDemoPage(reopenControls);
  }, RELOAD_DELAY_MS);
}

/**
 * Switches the theme for this viewer: stored and shown at once, applied by one
 * reload, which a switch back before it cancels. The controls reopen after it
 * when they were open.
 */
export function setDemoWorkspaceTheme(
  on: boolean,
  reopenControls: boolean
): void {
  state().setOn(on);
  apply(reopenControls);
}

/**
 * Whether the theme covers `kitId`: under it Original Macro is not what the
 * page shows, so a brand picker offers it rather than marking it applied.
 */
export function demoWorkspaceThemeCovers(kitId: string): boolean {
  return kitId === ORIGINAL_KIT_ID && demoWorkspaceThemeRequested();
}

/**
 * A person picked a brand by hand: Original Macro means Macro's own interface
 * too, so a running workspace theme goes with that pick.
 */
export function leaveDemoWorkspaceThemeFor(
  kitId: string,
  reopenControls: boolean
): void {
  if (!demoWorkspaceThemeCovers(kitId)) return;
  setDemoWorkspaceTheme(false, reopenControls);
}

/**
 * The same pick for a caller that may reload by itself: stored at once, so
 * that reload finds the theme off. True when the theme went; where the caller
 * does not reload, it applies it with `setDemoWorkspaceTheme(false, …)`.
 */
export function storeDemoWorkspaceThemeOffFor(kitId: string): boolean {
  if (!demoWorkspaceThemeCovers(kitId)) return false;
  state().setOn(false);
  persist();
  return true;
}

/**
 * Names the wordmark (at most 32 characters, as the link does). While the
 * theme is off the name waits for the switch; while it is on, the reload
 * applies it.
 */
export function setDemoWorkspaceThemeName(
  text: string,
  reopenControls: boolean
): void {
  const { on, setName } = state();
  setName(normalizeWorkspaceShellName(text) ?? '');
  if (on()) apply(reopenControls);
}
