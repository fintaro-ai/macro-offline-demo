/**
 * `?demo-gallery` in a link: the demo opens its gallery
 * (`#/demo-gallery`, `gallery-page.tsx`), where every UI kit variant, brand,
 * colour mode, logo header and start can be browsed and opened. Like
 * `?demo-ui`, a deliberate demo page that needs no `?demo-tools`; the plain
 * URL never shows it.
 *
 * The parameter stays in the address, so a reload stays in the gallery and
 * the links it opens (new tabs without it) are the plain demo plus their own
 * choices. With `?demo-tools` the route also opens from the demo controls.
 * Import-free, so the installer runs it at boot.
 */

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

/** Puts a `?demo-gallery` page on the gallery's route; the parameter stays. */
export function applyGalleryBootParam(): void {
  if (!galleryLinked()) return;
  const url = new URL(location.href);
  const hash = `#${GALLERY_ROUTE_PATH}`;
  if (url.hash === hash) return;
  url.hash = hash;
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
