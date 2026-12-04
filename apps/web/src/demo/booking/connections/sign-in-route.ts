// The simulated provider sign-in, mounted only in demo builds among the
// sign-in pages (`routes/app-router-view.tsx`). The view loads as its own chunk.
import { defineRoute } from '@app/lib/split-router';
import { lazyNamed } from '@core/util/lazyNamed';
import { DEMO_SIGN_IN_PATH } from './paths';

/** `#/demo-sign-in?link_id=<pending link>` */
export const demoSignInRoute = defineRoute({
  id: 'demo-sign-in',
  path: DEMO_SIGN_IN_PATH,
  externalSearch: '*',
});

export const DemoSignInView = lazyNamed(
  () => import('./sign-in-view'),
  'DemoSignInView'
);
