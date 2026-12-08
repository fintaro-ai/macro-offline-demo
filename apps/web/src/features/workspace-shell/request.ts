/**
 * Whether this browser asked for the workspace shell in a demo build, and
 * under which name. `?workspace-shell` turns it on, `?workspace-shell=<name>`
 * also names the wordmark, and `?workspace-shell=off` turns it off again; the
 * choice is remembered in localStorage. The key carries the demo's storage
 * prefix, so the demo's resets keep it (`demo/lifecycle.ts`). Builds outside
 * the demo ignore the URL and read only `VITE_WORKSPACE_SHELL` and
 * `VITE_WORKSPACE_SHELL_NAME` (`WORKSPACE_SHELL` in `featureFlags.ts`).
 *
 * Imports only `demo/mode` (which imports nothing): `featureFlags.ts`
 * evaluates it while the app still loads.
 */
import { DEMO_MODE } from '@app/demo/mode';

export const WORKSPACE_SHELL_STORAGE_KEY = 'macro-demo:workspace-shell';

/** What localStorage holds while the shell is on without a name. */
const ON_WITHOUT_NAME = '1';
const OFF_VALUES = ['off', '0', 'false'];
const NAME_MAX_LENGTH = 32;

function readStored(): string | null {
  try {
    const param = new URLSearchParams(location.search).get('workspace-shell');
    if (param === null)
      return localStorage.getItem(WORKSPACE_SHELL_STORAGE_KEY);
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
