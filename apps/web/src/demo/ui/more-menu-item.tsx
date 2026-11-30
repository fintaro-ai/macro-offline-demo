// The demo controls' row in the phone's More menu (`MoreViewsDrawer` in
// `components/app/mobile/MobileDockRow.tsx`), in demo builds only.
import { t } from '@app/lib/i18n';
import { MobileDrawer } from '@components/app/mobile/MobileDrawer';
import PresentationIcon from '@icon/system/regular/presentation.svg';
import { Show } from 'solid-js';
import { demoShellVisible, requestDemoShell } from './visibility';

export function DemoMoreMenuItem() {
  return (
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
    </Show>
  );
}
