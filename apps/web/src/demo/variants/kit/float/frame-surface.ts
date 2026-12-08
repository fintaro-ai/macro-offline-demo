/**
 * A floating frame's own surface is see-through, so the wallpaper the page
 * draws shows between the windows. Two things make that work:
 *
 * - **No background** on `html`, `body` (`float.css`, under
 *   `[data-kit-float]`) and on every element between `body` and the desk
 *   (Macro's app shell paints its page colour there), cleared inline here.
 * - **The same `color-scheme` as the page's frame element.** When the frame
 *   element's used colour scheme differs from the frame document's, the
 *   browser paints an opaque canvas behind the frame whatever its
 *   backgrounds say. Macro sets none (`normal`), and a kit sets `light` or
 *   `dark` on its root, so the frame copies the scheme the page computes for
 *   its frame element and follows every change to it.
 * - **The kit's brand tokens** (`KIT_BRAND_TOKENS`: accent, the ink on it,
 *   fonts, radius) are copied from the frame element onto the frame's root
 *   too, so the windows' chrome (`float.css`) wears the kit's look; a token
 *   the page leaves unset falls back to Macro's own.
 *
 * The page is same-origin (`frame-env.ts`); without a readable frame element
 * (a demo opened as a file in some browsers) the scheme stays the frame's.
 */

import { KIT_BRAND_TOKENS } from '../brand-tokens';

/** Marks a document as a floating kit frame: `float.css` keys off it. */
export const FLOAT_ATTRIBUTE = 'data-kit-float';

/**
 * Dispatched on the frame document on every change to the page's frame
 * element or its ancestors (a theme, accent, font or brand change), so
 * windows that copy the page's tokens (`../../warmthunder/native-window.tsx`)
 * read them again: the frame's own root only changes with the scheme.
 */
export const PAGE_LOOK_EVENT = 'kit:page-look';

/** The colour scheme the page computes for this frame's element, if readable. */
export function frameElementScheme(view: Window): string | undefined {
  let owner: Element | null = null;
  try {
    owner = view.frameElement;
  } catch {
    // A frame element of another origin is not ours to read.
    return undefined;
  }
  const ownerView = owner?.ownerDocument.defaultView;
  if (!owner || !ownerView) return undefined;
  return ownerView.getComputedStyle(owner).colorScheme || undefined;
}

/**
 * The kit's brand tokens the page computes for this frame's element, by
 * name; empty without a readable frame element.
 */
export function frameElementTokens(view: Window): Record<string, string> {
  let owner: Element | null = null;
  try {
    owner = view.frameElement;
  } catch {
    return {};
  }
  const style = owner?.ownerDocument.defaultView?.getComputedStyle(owner);
  const tokens: Record<string, string> = {};
  for (const token of KIT_BRAND_TOKENS) {
    const value = style?.getPropertyValue?.(token).trim();
    if (value) tokens[token] = value;
  }
  return tokens;
}

/** The elements between `body` and `root`, nearest first. */
function ancestorsBelowBody(root: HTMLElement): HTMLElement[] {
  const body = root.ownerDocument.body;
  const chain: HTMLElement[] = [];
  for (
    let element = root.parentElement;
    element && element !== body;
    element = element.parentElement
  )
    chain.push(element);
  return chain;
}

/** The frame element and its ancestors in the page, for watching. */
function ownerChain(view: Window): Element[] {
  let owner: Element | null = null;
  try {
    owner = view.frameElement;
  } catch {
    return [];
  }
  const chain: Element[] = [];
  for (let element = owner; element; element = element.parentElement)
    chain.push(element);
  return chain;
}

/**
 * Makes the frame around `root` (the desk) see-through and keeps its colour
 * scheme on the page's; `kit` names the kit on `data-kit`. Returns the undo.
 */
export function installFrameSurface(
  root: HTMLElement,
  kit: string
): () => void {
  const doc = root.ownerDocument;
  const view = doc.defaultView;
  const html = doc.documentElement;
  html.setAttribute(FLOAT_ATTRIBUTE, '');
  if (kit) html.setAttribute('data-kit', kit);

  const cleared = ancestorsBelowBody(root).map((element) => ({
    element,
    value: element.style.getPropertyValue('background'),
    priority: element.style.getPropertyPriority('background'),
  }));
  for (const { element } of cleared)
    element.style.setProperty('background', 'transparent', 'important');

  const followScheme = () => {
    if (!view) return;
    const scheme = frameElementScheme(view);
    if (scheme === undefined) return;
    if (html.style.colorScheme !== scheme) html.style.colorScheme = scheme;
  };
  followScheme();
  const followTokens = () => {
    if (!view) return;
    const tokens = frameElementTokens(view);
    for (const token of KIT_BRAND_TOKENS) {
      const value = tokens[token];
      if (value === undefined) html.style.removeProperty(token);
      else if (html.style.getPropertyValue(token) !== value)
        html.style.setProperty(token, value);
    }
  };
  followTokens();
  const followPage = () => {
    followScheme();
    followTokens();
    doc.dispatchEvent(new Event(PAGE_LOOK_EVENT));
  };

  // The observer is the page's and watches the page's elements, but its
  // callback is this document's: it has to go when this document does
  // (a reload, a restart, the variant left), or the page keeps the whole
  // old frame alive and calls into it on every theme change.
  let stops: (() => void)[] = [];
  const watch = () => {
    stopWatching();
    const watched = view ? ownerChain(view) : [];
    const OwnerObserver =
      watched[0]?.ownerDocument.defaultView?.MutationObserver;
    if (OwnerObserver && watched.length > 0) {
      const observer = new OwnerObserver(followPage);
      for (const element of watched)
        observer.observe(element, {
          attributes: true,
          attributeFilter: ['class', 'style', 'data-theme', 'data-theme-light'],
        });
      stops.push(() => observer.disconnect());
    }
    const query = view?.matchMedia?.('(prefers-color-scheme: dark)');
    if (query) {
      query.addEventListener('change', followScheme);
      stops.push(() => query.removeEventListener('change', followScheme));
    }
  };
  function stopWatching() {
    for (const stop of stops) stop();
    stops = [];
  }
  // Back from the back/forward cache: the same document, watching again.
  const onPageShow = (event: PageTransitionEvent) => {
    if (!event.persisted) return;
    followScheme();
    followTokens();
    watch();
  };
  watch();
  view?.addEventListener('pagehide', stopWatching);
  view?.addEventListener('pageshow', onPageShow);

  return () => {
    stopWatching();
    view?.removeEventListener('pagehide', stopWatching);
    view?.removeEventListener('pageshow', onPageShow);
    for (const { element, value, priority } of cleared) {
      if (value) element.style.setProperty('background', value, priority);
      else element.style.removeProperty('background');
    }
    html.removeAttribute(FLOAT_ATTRIBUTE);
    html.removeAttribute('data-kit');
    html.style.removeProperty('color-scheme');
    for (const token of KIT_BRAND_TOKENS) html.style.removeProperty(token);
  };
}
