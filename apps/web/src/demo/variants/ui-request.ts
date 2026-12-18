/**
 * `?demo-ui=<variant>` in a link: the demo opens straight into a UI kit
 * variant (`?demo-ui=warmthunder`), without the demo's tools. The installer
 * reads it on every load after the boot wipe and remembers the variant; the
 * parameter stays in the address, so the address names the page it shows
 * and can be copied as it is. A page with no route yet (a fresh link) is
 * put on the variant's route (`#/variants/<variant>`); a page that already
 * shows a route keeps it, so a reload stays where it was. `?demo-ui=macro`
 * (or `off`) forgets it again and goes from the address, as an unknown
 * value does: Macro's own interface writes no parameter.
 *
 * The remembered variant lives under the world prefix, so `?demo-reset`
 * forgets it with the worlds and the next plain visit is macro main. It only
 * opens the variant's route (`access.ts`); it adds nothing to Macro's own
 * screens. Import-free apart from the variant list, so `install.ts` can run
 * it before any app module.
 */
import { hashHasNoRoute } from '../boot-route';
import { DEMO_THEME_PARAM } from '../studio/engine/theme-request';
import { isVariant, variantRoutePath } from './registry';

export const DEMO_UI_PARAM = 'demo-ui';

/** Under `LOCAL_STORAGE_WORLD_PREFIX` (`store/persistence.ts`): a reset clears it. */
export const DEMO_UI_STORAGE_KEY = 'macro-demo:world:ui-kit';

/**
 * The `?demo-theme=` a kit link carried, as written, until the kit takes
 * it (`takeUiKitTheme`): the app's colour mode is `theme-request.ts`'s, the
 * kit's own theme setting follows the same link once.
 */
export const DEMO_UI_THEME_KEY = 'macro-demo:world:ui-kit-theme';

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
/** This load's link's colour mode, for a page without storage. */
let linkedThemeThisLoad: string | undefined;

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

/** The variant remembered from an earlier load, if storage can be read. */
function storedUiKit(): string | null | undefined {
  try {
    return localStorage.getItem(DEMO_UI_STORAGE_KEY);
  } catch {
    return undefined;
  }
}

/**
 * Applies a link's `?demo-ui=`. A variant is remembered and stays in the
 * address; a page without a route moves to the variant's. The kit's colour
 * mode (`?demo-theme=`) is handed to the kit only when the link names
 * another kit than the one remembered, so a reload of the same address
 * never resets the theme the kit was set to since. `macro` forgets the
 * variant; it and an unknown value go from the address.
 */
export function applyUiBootParam(): void {
  const url = new URL(location.href);
  if (!url.searchParams.has(DEMO_UI_PARAM)) return;
  const request = uiRequest(url.searchParams.get(DEMO_UI_PARAM));
  if (request?.kind === 'variant') {
    if (hashHasNoRoute(url.hash)) {
      url.hash = variantRoutePath(request.id);
      history.replaceState(history.state, '', url.href);
    }
  } else {
    url.searchParams.delete(DEMO_UI_PARAM);
    history.replaceState(history.state, '', url.href);
  }
  if (!request) return;
  if (request.kind === 'macro') {
    linkedThisLoad = undefined;
    linkedThemeThisLoad = undefined;
    try {
      localStorage.removeItem(DEMO_UI_STORAGE_KEY);
      localStorage.removeItem(DEMO_UI_THEME_KEY);
    } catch {
      // Without storage nothing was remembered.
    }
    return;
  }
  linkedThisLoad = request.id;
  // The same kit as remembered: its theme was taken on the load that
  // switched to it, and the kit keeps its own since.
  if (storedUiKit() === request.id) return;
  const theme = url.searchParams.get(DEMO_THEME_PARAM) ?? undefined;
  linkedThemeThisLoad = theme;
  try {
    localStorage.setItem(DEMO_UI_STORAGE_KEY, request.id);
    if (theme === undefined) localStorage.removeItem(DEMO_UI_THEME_KEY);
    else localStorage.setItem(DEMO_UI_THEME_KEY, theme);
  } catch {
    // Without storage the link holds for this load only.
  }
}

/**
 * The colour mode (`?demo-theme=`, unparsed) the link that opened the kit
 * named, once: the kit sets its own theme from it and it is forgotten.
 */
export function takeUiKitTheme(): string | undefined {
  const linked = linkedThemeThisLoad;
  linkedThemeThisLoad = undefined;
  try {
    const stored = localStorage.getItem(DEMO_UI_THEME_KEY);
    localStorage.removeItem(DEMO_UI_THEME_KEY);
    return stored ?? linked;
  } catch {
    return linked;
  }
}
