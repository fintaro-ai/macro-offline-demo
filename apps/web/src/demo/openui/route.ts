import { defineRoute } from '@app/lib/split-router';
import { lazyNamed } from '@core/util/lazyNamed';
import { OPENUI_PREVIEW_ID } from './ids';

export { OPENUI_PREVIEW_ID };

export const openUIPreviewRoute = defineRoute({
  id: 'view-openui-preview',
  path: OPENUI_PREVIEW_ID,
  claim: () => ({ namespace: 'component', id: OPENUI_PREVIEW_ID }),
});

export const OpenUIPreviewRouteView = lazyNamed(
  () => import('./route-view'),
  'OpenUIPreviewRouteView'
);
