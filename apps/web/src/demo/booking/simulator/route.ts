// The booking page simulator's pane route, mounted only in demo builds
// (`routes/app-router-view.tsx`). The view loads as its own chunk.
import { defineRoute } from '@app/lib/split-router';
import { lazyNamed } from '@core/util/lazyNamed';
import { BOOKING_SIMULATOR_VIEW_ID } from './route-path';

/** `#/booking-simulator`; split content `{ type: 'component', id: 'booking-simulator' }` opens it. */
export const bookingSimulatorRoute = defineRoute({
  id: `view-${BOOKING_SIMULATOR_VIEW_ID}`,
  path: BOOKING_SIMULATOR_VIEW_ID,
  claim: () => ({ namespace: 'component', id: BOOKING_SIMULATOR_VIEW_ID }),
});

export const BookingSimulatorRouteView = lazyNamed(
  () => import('./simulator-view'),
  'BookingSimulatorRouteView'
);
