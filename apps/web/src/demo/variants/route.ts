// The UI kit variants' route, mounted only in demo builds
// (`routes/app-router-view.tsx`), outside the app shell: a variant draws its
// own shell. The view loads as its own chunk.
import { defineRoute } from '@app/lib/split-router';
import { lazyNamed } from '@core/util/lazyNamed';

/** `#/variants/<variant>`, e.g. `#/variants/warmthunder`. */
export const variantRoute = defineRoute({
  id: 'demo-variants',
  path: 'variants/:variant',
  externalSearch: '*',
});

export const VariantRouteView = lazyNamed(
  () => import('./variant-shell'),
  'VariantRouteView'
);
