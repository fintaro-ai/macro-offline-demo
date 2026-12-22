/**
 * Whether this browser asked for the workspace shell in a demo build, and
 * under which name. `?workspace-shell` turns it on, `?workspace-shell=<name>`
 * also names the wordmark, and `?workspace-shell=off` turns it off again; the
 * choice is remembered in localStorage. A link without the parameter that asks
 * for the plain app, a `?demo-reset` or Original Macro by name
 * (`?demo-brand=macro`), forgets the choice too, as an in-app reset does
 * (`demo/lifecycle.ts`). Builds outside the demo ignore the URL and read only
 * `VITE_WORKSPACE_SHELL` and `VITE_WORKSPACE_SHELL_NAME` (`WORKSPACE_SHELL` in
 * `featureFlags.ts`).
 *
 * Imports only `demo/mode` and `demo/url-state/params` (which import
 * nothing): `featureFlags.ts` evaluates it while the app still loads.
 */
import { DEMO_MODE } from '@app/demo/mode';
import {
  DEMO_BRAND_KEY,
  ORIGINAL_BRAND_WORDS,
} from '@app/demo/url-state/params';

export const WORKSPACE_SHELL_PARAM = 'workspace-shell';
export const WORKSPACE_SHELL_STORAGE_KEY = 'macro-demo:workspace-shell';

/** What localStorage holds while the shell is on without a name. */
const ON_WITHOUT_NAME = '1';
/** `demo/lifecycle.ts`'s one-shot reset. */
const RESET_PARAM = 'demo-reset';
const OFF_VALUES = ['off', '0', 'false'];
export const WORKSPACE_SHELL_NAME_MAX_LENGTH = 32;
const NAME_MAX_LENGTH = WORKSPACE_SHELL_NAME_MAX_LENGTH;

/** Whether a link asks for the app as Macro ships it. */
function asksForPlainApp(search: URLSearchParams): boolean {
  if (search.has(RESET_PARAM)) return true;
  const brand = search.get(DEMO_BRAND_KEY)?.trim().toLowerCase();
  return brand !== undefined && ORIGINAL_BRAND_WORDS.includes(brand);
}

function readStored(): string | null {
  try {
    const search = new URLSearchParams(location.search);
    const param = search.get(WORKSPACE_SHELL_PARAM);
    if (param === null) {
      if (!asksForPlainApp(search)) {
        return localStorage.getItem(WORKSPACE_SHELL_STORAGE_KEY);
      }
      localStorage.removeItem(WORKSPACE_SHELL_STORAGE_KEY);
      return null;
    }
    if (OFF_VALUES.includes(param)) {
      localStorage.removeItem(WORKSPACE_SHELL_STORAGE_KEY);
      return null;
    }
    const name = param.trim().slice(0, NAME_MAX_LENGTH);
    const value = name === '' || name === 'true' ? ON_WITHOUT_NAME : name;
    localStorage.setItem(WORKSPACE_SHELL_STORAGE_KEY, value);
    return value;
  } catch {
    return null;
  }
}

/**
 * The wordmark name a text asks for: trimmed and cut to the limit; none for
 * the words that mean "on without a name" or "off" in a link or in storage.
 */
export function normalizeWorkspaceShellName(
  text: string | null | undefined
): string | undefined {
  const name = (text ?? '').trim().slice(0, NAME_MAX_LENGTH).trim();
  if (name === '' || name === 'true' || name === ON_WITHOUT_NAME)
    return undefined;
  return OFF_VALUES.includes(name) ? undefined : name;
}

/**
 * Stores the demo controls' choice the way the link does (`readStored`): on
 * keeps the name (or `1`), off removes the key. Without storage the choice
 * lasts for this page only.
 */
export function writeWorkspaceShellChoice(on: boolean, name?: string): void {
  try {
    if (!on) localStorage.removeItem(WORKSPACE_SHELL_STORAGE_KEY);
    else {
      localStorage.setItem(
        WORKSPACE_SHELL_STORAGE_KEY,
        normalizeWorkspaceShellName(name) ?? ON_WITHOUT_NAME
      );
    }
  } catch {
    // Without storage the shell keeps this page's choice.
  }
}

/**
 * Takes `?workspace-shell` out of the address: the link's value wins over the
 * stored choice on every load, so a switch in the demo controls drops it
 * before the reload that applies the switch.
 */
export function dropWorkspaceShellParam(): void {
  try {
    const url = new URL(location.href);
    if (!url.searchParams.has(WORKSPACE_SHELL_PARAM)) return;
    url.searchParams.delete(WORKSPACE_SHELL_PARAM);
    history.replaceState(history.state, '', url.href);
  } catch {
    // Without history access the link's choice stays in the address.
  }
}

// Outside the demo the URL and the stored choice are never read or written
const stored = DEMO_MODE ? readStored() : null;

export function workspaceShellRequested(): boolean {
  return stored !== null;
}

/**
 * The name the wordmark shows: the build's `VITE_WORKSPACE_SHELL_NAME`, else
 * the name given in the demo URL, else none (the view shows its default).
 */
export function workspaceShellName(): string | undefined {
  const fromBuild = import.meta.env.VITE_WORKSPACE_SHELL_NAME?.trim();
  if (fromBuild) return fromBuild.slice(0, NAME_MAX_LENGTH);
  if (stored === null || stored === ON_WITHOUT_NAME) return undefined;
  return stored;
}
