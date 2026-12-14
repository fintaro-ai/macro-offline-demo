// The Netzplan's pane route, mounted only in demo builds
// (`routes/app-router-view.tsx`, `componentRegistry.tsx`). The view loads as
// its own chunk.
import { defineRoute } from '@app/lib/split-router';
import { lazyNamed } from '@core/util/lazyNamed';
import { DEMO_MAP_PARAM, NETZPLAN_VIEW_ID } from './request';

/**
 * `#/netzplan`; split content `{ type: 'component', id: 'netzplan' }` opens
 * it. It keeps `?demo-map` in the address (`request.ts`).
 */
export const netzplanRoute = defineRoute({
  id: `view-${NETZPLAN_VIEW_ID}`,
  path: NETZPLAN_VIEW_ID,
  externalSearch: [DEMO_MAP_PARAM],
  claim: () => ({ namespace: 'component', id: NETZPLAN_VIEW_ID }),
});

export const NetzplanRouteView = lazyNamed(
  () => import('./netzplan-view'),
  'NetzplanRouteView'
);
