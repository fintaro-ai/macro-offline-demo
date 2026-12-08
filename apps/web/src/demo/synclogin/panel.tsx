// The SyncLogin screens' index in the demo controls (demo tools only). Loaded
// by `install.ts` with the demo tools; the section hides itself otherwise.
import { t } from '@app/lib/i18n';
import { Suspense } from 'solid-js';
import { DEMO_MODE } from '../mode';
import { DEMO_TOOLS } from '../tools';
import { registerDemoPanelSection } from '../ui/extensions';
import { SyncloginScreenIndex } from './screen-index';

registerDemoPanelSection({
  id: 'synclogin:screens',
  order: 800,
  shown: () => DEMO_MODE && DEMO_TOOLS,
  render: () => (
    <section class="flex flex-col gap-2">
      <h3 class="text-xs font-medium text-ink-muted">
        {t('demoSynclogin.name')}
      </h3>
      <Suspense>
        <SyncloginScreenIndex />
      </Suspense>
    </section>
  ),
});
