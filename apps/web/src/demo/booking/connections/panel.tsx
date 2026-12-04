/**
 * Puts the Sync-Protokoll of connected calendar accounts and the booking
 * page simulator link into the demo controls (`ui/extensions.ts`). The
 * section's UI loads with the controls, not with the demo backend.
 */
import { lazyNamed } from '@core/util/lazyNamed';
import { Suspense } from 'solid-js';
import { registerDemoPanelSection } from '../../ui/extensions';

const SyncLogSection = lazyNamed(
  () => import('./sync-log-section'),
  'SyncLogSection'
);

registerDemoPanelSection({
  id: 'booking:sync-log',
  order: 650,
  render: () => (
    <Suspense>
      <SyncLogSection />
    </Suspense>
  ),
});
