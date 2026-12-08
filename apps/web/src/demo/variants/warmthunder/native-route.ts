// Warmthunder's native views as Macro pane routes, mounted only in demo
// builds (`routes/app-router-view.tsx`, `componentRegistry.tsx`): each is
// `#/wt-native/<view>`, so a floating frame opens, stacks, saves and
// restores it like any Macro window (`kit/native-window.ts`). The views
// load as one chunk of their own.
import { defineRoute } from '@app/lib/split-router';
import { lazyNamed } from '@core/util/lazyNamed';
import type { VariantNativeView } from '../frame-messages';
import { NATIVE_ROUTE_SEGMENT } from '../kit/native-window';

const loadWindows = () => import('./native-window');

const nativeRoute = (view: VariantNativeView) =>
  defineRoute({
    id: `view-${NATIVE_ROUTE_SEGMENT}-${view}`,
    path: `${NATIVE_ROUTE_SEGMENT}/${view}`,
    claim: () => ({
      namespace: 'component',
      id: `${NATIVE_ROUTE_SEGMENT}-${view}`,
    }),
  });

/**
 * Each native view's route, its split component id (`wt-native-board`)
 * and its view. One route per view, so every view has its own content id:
 * two native windows never dedupe into one.
 */
export const WT_NATIVE_ROUTES = [
  {
    view: 'board',
    componentId: `${NATIVE_ROUTE_SEGMENT}-board`,
    route: nativeRoute('board'),
    View: lazyNamed(loadWindows, 'WtNativeBoardWindow'),
  },
  {
    view: 'notes',
    componentId: `${NATIVE_ROUTE_SEGMENT}-notes`,
    route: nativeRoute('notes'),
    View: lazyNamed(loadWindows, 'WtNativeNotesWindow'),
  },
  {
    view: 'agenda',
    componentId: `${NATIVE_ROUTE_SEGMENT}-agenda`,
    route: nativeRoute('agenda'),
    View: lazyNamed(loadWindows, 'WtNativeAgendaWindow'),
  },
] as const satisfies readonly {
  view: VariantNativeView;
  componentId: string;
  route: unknown;
  View: unknown;
}[];

/**
 * Loads the native windows' chunk ahead of the first open, so a board
 * window paints within a frame or two of the press. A floating frame calls
 * it once it is idle.
 */
export function preloadNativeWindows(): Promise<unknown> {
  return Promise.all(WT_NATIVE_ROUTES.map((entry) => entry.View.preload()));
}
