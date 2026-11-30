import {
  type PaneId,
  routePatternPath,
  useSplitRouter,
} from '@app/lib/split-router';
import { createComputed, onCleanup, untrack } from 'solid-js';
import { setRoutePatternSource } from './route-pattern';

/** Route parameters that hold a page kind, not an id. */
const KIND_PARAMS = ['type'] as const;

/**
 * Tells the Umami provider which route pattern the person is on: the pane
 * that navigated last, because a page view fires right after its navigation.
 * Call inside the split router.
 */
export function useRoutePatternSource() {
  const router = useSplitRouter();
  const seen = new Map<PaneId, string>();
  let lastPane: PaneId | undefined;

  createComputed(() => {
    for (const pane of router.panes()) {
      const entry = router.entry(pane);
      if (entry && seen.get(pane) !== entry.id) {
        seen.set(pane, entry.id);
        lastPane = pane;
      }
    }
  });

  setRoutePatternSource(() =>
    untrack(() => {
      const pane = lastPane ?? router.panes()[0];
      const entry = pane === undefined ? undefined : router.entry(pane);
      return entry
        ? routePatternPath(router.routes, entry.location.route, KIND_PARAMS)
        : undefined;
    })
  );
  onCleanup(() => setRoutePatternSource(undefined));
}
