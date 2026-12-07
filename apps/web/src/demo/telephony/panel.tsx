/**
 * Puts the telephony simulation into the demo controls (`ui/extensions.ts`,
 * `?demo-tools` only). The section's UI loads with the controls, not with
 * the demo backend.
 */
import { lazyNamed } from '@core/util/lazyNamed';
import { Suspense } from 'solid-js';
import { registerDemoPanelSection } from '../ui/extensions';

const TelephonySection = lazyNamed(
  () => import('./section'),
  'TelephonySection'
);

registerDemoPanelSection({
  id: 'telephony',
  order: 660,
  render: () => (
    <Suspense>
      <TelephonySection />
    </Suspense>
  ),
});
