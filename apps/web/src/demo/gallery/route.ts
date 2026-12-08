// The demo gallery's route, mounted only in demo builds
// (`routes/app-router-view.tsx`), outside the app shell: the gallery draws
// its own page. The view loads as its own chunk.
import { defineRoute } from '@app/lib/split-router';
import { lazyNamed } from '@core/util/lazyNamed';

/** `#/demo-gallery` (`request.ts`: `?demo-gallery` opens it). */
export const galleryRoute = defineRoute({
  id: 'demo-gallery',
  path: 'demo-gallery',
  externalSearch: '*',
});

export const GalleryRouteView = lazyNamed(
  () => import('./gallery-page'),
  'GalleryRouteView'
);
