// The public page of an artifact, mounted only in demo builds
// (`routes/app-router-view.tsx`), outside the app shell: the page draws
// nothing but the dashboard. The view loads as its own chunk.
import { defineRoute } from '@app/lib/split-router';
import { lazyNamed } from '@core/util/lazyNamed';
import { SHARED_ARTIFACT_PATH } from './core/share-link';

/** `#/shared/<documentId>`; `publicPageUrl` builds the link. */
export const sharedArtifactRoute = defineRoute({
  id: 'shared-artifact',
  path: `${SHARED_ARTIFACT_PATH}/:documentId`,
  externalSearch: '*',
});

export const SharedArtifactRouteView = lazyNamed(
  () => import('./views/shared-artifact-view'),
  'SharedArtifactRouteView'
);
