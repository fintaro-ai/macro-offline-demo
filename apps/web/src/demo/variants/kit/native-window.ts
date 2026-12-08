/**
 * A kit's own views (`VariantNativeView`: board, notes, agenda) as windows
 * of a floating frame. Each has its own Macro route, `/wt-native/<view>`
 * (a component route the demo registers under `DEMO_MODE`), so a native
 * window is a Macro pane like any other: it opens, closes, stacks, saves
 * and comes back through the same split router as Mail or Tasks.
 */
import { NATIVE_VIEWS, type VariantNativeView } from '../frame-messages';

/** The route segment every native window's path starts with. */
export const NATIVE_ROUTE_SEGMENT = 'wt-native';

/** The pane path of a native window, e.g. `/wt-native/board`. */
export function nativeWindowHref(view: VariantNativeView): string {
  return `/${NATIVE_ROUTE_SEGMENT}/${view}`;
}

const NATIVE_PATH = new RegExp(`^/${NATIVE_ROUTE_SEGMENT}/([a-z]+)(?:[/?]|$)`);

/** The native view a pane path shows, or undefined for any other route. */
export function nativeViewOf(href: string): VariantNativeView | undefined {
  const found = NATIVE_PATH.exec(href)?.[1];
  return NATIVE_VIEWS.find((view) => view === found);
}
