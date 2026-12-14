// The demo controls', live together's and the live agent's rows in the phone's More menu (`MoreViewsDrawer` in
// `components/app/mobile/MobileDockRow.tsx`), in demo builds only.
import { t } from '@app/lib/i18n';
import { MobileDrawer } from '@components/app/mobile/MobileDrawer';
import CursorIcon from '@icon/system/regular/cursor.svg';
import PresentationIcon from '@icon/system/regular/presentation.svg';
import ShareNetworkIcon from '@icon/system/regular/share-network.svg';
import { Show } from 'solid-js';
import {
  liveTogetherAvailable,
  liveTogetherSessionActive,
  requestLiveTogether,
} from '../live-together/request';
import { demoAgentOffered } from '../settings/access';
import { DEMO_TOOLS } from '../tools';
import { demoShellVisible, requestDemoShell } from './visibility';

export function DemoMoreMenuItem() {
  return (
    <>
      <Show when={liveTogetherAvailable()}>
        <MobileDrawer.Close
          as={MobileDrawer.Item}
          aria-label={t('demoLiveTogether.menuItem')}
          data-demo-more-live
          onClick={() => requestLiveTogether()}
        >
          <ShareNetworkIcon class="size-4 shrink-0" />
          <span class="flex-1">{t('demoLiveTogether.menuItem')}</span>
          <Show when={liveTogetherSessionActive()}>
            <span
              class="size-2 shrink-0 rounded-full bg-success"
              data-demo-more-live-active
            />
          </Show>
        </MobileDrawer.Close>
      </Show>
      <Show when={demoShellVisible()}>
        <MobileDrawer.Close
          as={MobileDrawer.Item}
          aria-label={t('demo.shellMenuItem')}
          data-demo-more-item
          onClick={() => requestDemoShell('panel')}
        >
          <PresentationIcon class="size-4 shrink-0" />
          <span>{t('demo.shellMenuItem')}</span>
        </MobileDrawer.Close>
        {/* The live agent is one of the demo's tools (`?demo-tools`). */}
        <Show when={DEMO_TOOLS && demoAgentOffered()}>
          <MobileDrawer.Close
            as={MobileDrawer.Item}
            aria-label={t('demo.agentMenuItem')}
            data-demo-more-agent
            onClick={() => requestDemoShell('agent')}
          >
            <CursorIcon class="size-4 shrink-0" />
            <span>{t('demo.agentMenuItem')}</span>
          </MobileDrawer.Close>
        </Show>
      </Show>
    </>
  );
}
