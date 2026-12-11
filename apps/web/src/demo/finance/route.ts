import { defineRoute } from '@app/lib/split-router';
import { lazyNamed } from '@core/util/lazyNamed';
export const financeRoute = defineRoute({
  id: 'view-finance',
  path: 'finance',
  search: ['finance'],
  claim: () => ({ namespace: 'component', id: 'finance' }),
});
export const FinanceRouteView = lazyNamed(
  () => import('./route-view'),
  'FinanceRouteView'
);
