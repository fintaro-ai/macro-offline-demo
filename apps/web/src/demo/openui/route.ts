import { defineRoute } from '@app/lib/split-router';
import { lazyNamed } from '@core/util/lazyNamed';

export const OPENUI_PREVIEW_ID = 'openui-preview';

export const openUIPreviewRoute = defineRoute({
  id: 'view-openui-preview',
  path: OPENUI_PREVIEW_ID,
  claim: () => ({ namespace: 'component', id: OPENUI_PREVIEW_ID }),
});

export const OpenUIPreviewRouteView = lazyNamed(
  () => import('./route-view'),
  'OpenUIPreviewRouteView'
);
