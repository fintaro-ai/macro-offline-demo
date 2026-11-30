// The Branding Studio's pane route, mounted only in demo builds
// (`routes/app-router-view.tsx`). The view loads as its own chunk.
import { defineRoute } from '@app/lib/split-router';
import { lazyNamed } from '@core/util/lazyNamed';
import { z } from 'zod';
import { BRANDING_STUDIO_VIEW_ID } from './ui/route-path';

/** `#/branding-studio/<section>`; split content `{ type: 'component', id: 'branding-studio' }` opens it. */
export const brandingStudioRoute = defineRoute({
  id: `view-${BRANDING_STUDIO_VIEW_ID}`,
  path: 'branding-studio/:section?',
  params: z.object({ section: z.string().optional() }),
  claim: () => ({ namespace: 'component', id: BRANDING_STUDIO_VIEW_ID }),
});

export const BrandingStudioRouteView = lazyNamed(
  () => import('./ui/route-view'),
  'BrandingStudioRouteView'
);
