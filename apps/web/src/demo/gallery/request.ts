/**
 * `?demo-gallery` in a link: the demo opens its gallery
 * (`#/demo-gallery`, `gallery-page.tsx`), where every UI kit variant, brand,
 * colour mode, logo header and start can be browsed and opened. Like
 * `?demo-ui`, a deliberate demo page that needs no `?demo-tools`; the plain
 * URL never shows it.
 *
 * The parameter stays in the address. A page without a route goes to the
 * gallery; one that shows a route keeps it, so a reload or a copied address
 * stays on the view it names. The links the gallery opens (new tabs without
 * it) are the plain demo plus their own choices. With `?demo-tools` the
 * route also opens from the demo controls. Import-free apart from
 * `boot-route.ts`, so the installer runs it at boot.
 */
import { hashHasNoRoute } from '../boot-route';

export const DEMO_GALLERY_PARAM = 'demo-gallery';

/** The gallery's hash route. */
export const GALLERY_ROUTE_PATH = '/demo-gallery';

/** Whether this page was opened with `?demo-gallery`. */
export function galleryLinked(): boolean {
  try {
    return new URLSearchParams(location.search).has(DEMO_GALLERY_PARAM);
  } catch {
    return false;
  }
}

/**
 * Puts a `?demo-gallery` page on the gallery's route when it shows no route yet;
 * the parameter stays. A page that already shows a route (a reload, or an
 * address copied from another view) keeps it.
 */
export function applyGalleryBootParam(): void {
  if (!galleryLinked()) return;
  const url = new URL(location.href);
  if (!hashHasNoRoute(url.hash)) return;
  url.hash = `#${GALLERY_ROUTE_PATH}`;
  history.replaceState(history.state, '', url.href);
}

/** The rule for opening the route, over its inputs (`request.test.ts`). */
export function galleryAllowed(input: {
  demoMode: boolean;
  tools: boolean;
  linked: boolean;
}): boolean {
  return input.demoMode && (input.tools || input.linked);
}
