// The SyncLogin screens' route, mounted only in demo builds with the demo tools
// (`routes/app-router-view.tsx`). The view loads as its own chunk.
import { defineRoute } from '@app/lib/split-router';
import { lazyNamed } from '@core/util/lazyNamed';
import { z } from 'zod';

/** `#/demo-synclogin/<screen>`, and `#/demo-synclogin` for the index. */
export const demoSyncloginRoute = defineRoute({
  id: 'demo-synclogin',
  path: 'demo-synclogin/:screen?',
  params: z.object({ screen: z.string().optional() }),
});

// Pure, so a production build (where the route's gate is false) drops the view
// and its screens' chunk instead of keeping them in the bundle.
export const DemoSyncloginRouteView = /* @__PURE__ */ lazyNamed(
  () => import('./route-view'),
  'DemoSyncloginRouteView'
);
