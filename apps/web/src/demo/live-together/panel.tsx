/**
 * "Zusammen live" in the demo controls (`ui/extensions.ts`): what it does,
 * Live starten and the Netzplan, and the session's controls while one runs.
 * Only where the transport is on the page (demo builds).
 */
import { t } from '@app/lib/i18n';
import { lazyNamed } from '@core/util/lazyNamed';
import { Button } from '@ui';
import { Show, Suspense } from 'solid-js';
import { registerDemoPanelSection } from '../ui/extensions';
import { netzplanOffered, openNetzplan } from './netzplan';
import {
  liveTogetherAvailable,
  liveTogetherSessionActive,
  requestLiveTogether,
} from './request';

const LiveTogetherPanelControls = lazyNamed(
  () => import('./panel-controls'),
  'LiveTogetherPanelControls'
);

export function LiveTogetherSection() {
  return (
    <section class="flex flex-col gap-2" data-demo-live-section>
      <div class="px-2 pt-1 text-[11px] font-medium uppercase tracking-wide text-ink-extra-muted">
        {t('demoLiveTogether.title')}
      </div>
      <Show
        when={liveTogetherSessionActive()}
        fallback={
          <div class="flex flex-col gap-2 px-2">
            <p class="text-xs leading-5 text-ink-muted">
              {t('demoLiveTogether.panelSectionBody')}
            </p>
            <div class="flex flex-wrap gap-2">
              <Button
                size="sm"
                onClick={() => requestLiveTogether()}
                data-demo-live-panel-start
              >
                {t('demoLiveTogether.start')}
              </Button>
              <Show when={netzplanOffered()}>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={openNetzplan}
                >
                  {t('demoLiveTogether.mapOpen')}
                </Button>
              </Show>
            </div>
          </div>
        }
      >
        <Suspense>
          <LiveTogetherPanelControls />
        </Suspense>
      </Show>
    </section>
  );
}

registerDemoPanelSection({
  id: 'live-together',
  order: 650,
  shown: liveTogetherAvailable,
  render: () => <LiveTogetherSection />,
});
