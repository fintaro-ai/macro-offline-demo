/**
 * `?demo-ui=<variant>` in a link: the demo opens straight into a UI kit
 * variant (`?demo-ui=warmthunder`), without the demo's tools. The installer
 * reads it once after the boot wipe, removes it from the URL, remembers the
 * variant and puts the page on its route (`#/variants/<variant>`), so the
 * link is clean and a reload stays in the kit. `?demo-ui=macro` (or `off`)
 * forgets it again.
 *
 * The remembered variant lives under the world prefix, so `?demo-reset`
 * forgets it with the worlds and the next plain visit is macro main. It only
 * opens the variant's route (`access.ts`); it adds nothing to Macro's own
 * screens. Import-free apart from the variant list, so `install.ts` can run
 * it before any app module.
 */
import { isVariant, variantRoutePath } from './registry';

export const DEMO_UI_PARAM = 'demo-ui';

/** Under `LOCAL_STORAGE_WORLD_PREFIX` (`store/persistence.ts`): a reset clears it. */
export const DEMO_UI_STORAGE_KEY = 'macro-demo:world:ui-kit';

/** Words a link may use to go back to Macro's own interface. */
export const MACRO_WORDS: ReadonlySet<string> = new Set([
  'macro',
  'original',
  'off',
  'none',
  '0',
]);

export type DemoUiRequest = { kind: 'variant'; id: string } | { kind: 'macro' };

/** What a link's value asks for; undefined for an unknown value. */
export function uiRequest(
  value: string | null | undefined
): DemoUiRequest | undefined {
  const text = value?.trim().toLowerCase();
  if (!text) return undefined;
  if (MACRO_WORDS.has(text)) return { kind: 'macro' };
  return isVariant(text) ? { kind: 'variant', id: text } : undefined;
}

/** This load's link, for a page without storage. */
let linkedThisLoad: string | undefined;

/** The variant a link asked for on this or an earlier load, if any. */
export function requestedUiKit(): string | undefined {
  try {
    const stored = localStorage.getItem(DEMO_UI_STORAGE_KEY);
    if (stored && isVariant(stored)) return stored;
  } catch {
    // Without storage only this load's link counts.
  }
  return linkedThisLoad;
}

/**
 * Applies and removes a link's `?demo-ui=`. A variant is remembered and the
 * page moves to its route; `macro` forgets it; an unknown value only goes
 * from the URL.
 */
export function applyUiBootParam(): void {
  const url = new URL(location.href);
  if (!url.searchParams.has(DEMO_UI_PARAM)) return;
  const request = uiRequest(url.searchParams.get(DEMO_UI_PARAM));
  url.searchParams.delete(DEMO_UI_PARAM);
  if (request?.kind === 'variant') url.hash = variantRoutePath(request.id);
  history.replaceState(history.state, '', url.href);
  if (!request) return;
  linkedThisLoad = request.kind === 'variant' ? request.id : undefined;
  try {
    if (request.kind === 'variant') {
      localStorage.setItem(DEMO_UI_STORAGE_KEY, request.id);
    } else {
      localStorage.removeItem(DEMO_UI_STORAGE_KEY);
    }
  } catch {
    // Without storage the link holds for this load only.
  }
}
