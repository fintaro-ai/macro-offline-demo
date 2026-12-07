import {
  usePageViewTracking,
  withAuth,
} from '@components/app/split-layout/split-router/app-route-shell';
import { isMobile } from '@core/mobile/isMobile';
import { Show } from 'solid-js';
// The studio offers the whole font library; boot leaves it out.
import '../fonts/library';
import { StudioUiProvider } from './context';
import { StudioPhoneView } from './views/mobile/studio-view';
import { StudioView } from './views/studio-view';

/**
 * The Branding Studio pane. Computers and tablets get the full studio;
 * phones switch brands and check contrast (spec: no editing on phones), so
 * the switch is by phone width, not by touch.
 */
export const BrandingStudioRouteView = withAuth(() => {
  usePageViewTracking('branding-studio');
  return (
    <StudioUiProvider>
      <Show when={isMobile()} fallback={<StudioView />}>
        <StudioPhoneView />
      </Show>
    </StudioUiProvider>
  );
});
