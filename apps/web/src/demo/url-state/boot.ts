/**
 * Applies the address's state code (`?s=`, `code.ts`) on load, in two steps
 * the installer runs before the features read their parameters:
 *
 * 1. `expandStateCode`, first: the code's readable state is written into the
 *    address as readable parameters, where the address does not name a key
 *    itself (a readable key wins over the code),
 *    so every feature applies it the way it applies a hand-written link, and
 *    as idempotently: a value equal to the stored one changes nothing, so a
 *    reload never wipes or reloads again. The sync (`sync.ts`) packs them back
 *    into the code once the page runs.
 * 2. `applyCarriedState`, after the boot wipe: what only the code carries
 *    (`carry.ts`) goes into storage before the brand and themes boot.
 *
 * A code this page cannot read is dropped from the address, the rest of the
 * address applies, and one toast says so once the app is shown.
 */
import {
  readBootSnapshot,
  writeBootSnapshot,
} from '../studio/engine/persistence';
import { readKit } from '../studio/engine/schema';
import {
  applyCarriedTheme,
  applySidebarCollapsed,
  holdCarriedKit,
  holdCarriedTabs,
  sameKitContent,
} from './carry';
import { expandSearch, STATE_CODE_KEY, type StatePayload } from './code';
import { isFramedDocument } from './params';

let booted: StatePayload | undefined;
let unreadable = false;

/**
 * `url` with the code's readable state added where it names none, and the
 * code itself kept (the sync rewrites it). Returns the payload, or undefined
 * when `url` has no readable code (an unreadable one is removed).
 */
export function expandInto(url: URL): {
  payload: StatePayload | undefined;
  unreadable: boolean;
} {
  const result = expandSearch(url.search);
  if (result.search !== url.search) url.search = result.search;
  return { payload: result.payload, unreadable: result.unreadable };
}

/** Step 1: the code's readable state into the address. Not in a frame. */
export function expandStateCode(): void {
  booted = undefined;
  unreadable = false;
  if (isFramedDocument()) return;
  try {
    const url = new URL(location.href);
    if (!url.searchParams.has(STATE_CODE_KEY)) return;
    const result = expandInto(url);
    booted = result.payload;
    unreadable = result.unreadable;
    if (url.href !== location.href) {
      history.replaceState(history.state, '', url.href);
    }
  } catch (error) {
    console.warn('[demo] could not read the state code', error);
  }
}

/** Step 2: what only the code carries, into storage. */
export function applyCarriedState(payload = booted): void {
  if (!payload) return;
  const kit = payload.kit ? readKit(payload.kit) : undefined;
  if (kit) {
    const snapshot = readBootSnapshot();
    const shown = snapshot?.kind === 'kit' ? snapshot.kit : undefined;
    // Already the applied kit (this browser made the link, or a reload):
    // nothing to import.
    if (!shown || !sameKitContent(shown, kit)) {
      writeBootSnapshot({ kind: 'kit', kit });
      holdCarriedKit(kit);
    }
  }
  if (payload.themes?.light) applyCarriedTheme('light', payload.themes.light);
  if (payload.themes?.dark) applyCarriedTheme('dark', payload.themes.dark);
  if (payload.sidebarCollapsed !== undefined) {
    applySidebarCollapsed(payload.sidebarCollapsed);
  }
  if (payload.tabs) holdCarriedTabs(payload.tabs);
}

/** Whether this load dropped a code it could not read (`noticeUnreadableCode`). */
export function stateCodeWasUnreadable(): boolean {
  return unreadable;
}

/** The payload this load applied, for tests. */
export function bootedStatePayload(): StatePayload | undefined {
  return booted;
}
