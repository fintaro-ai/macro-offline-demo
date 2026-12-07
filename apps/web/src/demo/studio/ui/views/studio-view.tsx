import { ViewShell } from '@app/components/view-shell';
import { useNavigate, useParams } from '@app/lib/split-router';
import { SplitPanel } from '@components/app/split-panel';
import { fireAndForget } from '@core/util/fireAndForget';
import { lazy } from '@core/util/lazy';
import { Spinner } from '@ui/components/Spinner';
import { Match, Suspense, Switch } from 'solid-js';
import { StudioSidebar } from '../components/studio-sidebar';
import { StudioTopBar } from '../components/studio-top-bar';
import { BRANDING_STUDIO_PATH } from '../route-path';
import { DEFAULT_SECTION, isSectionId, type SectionId } from '../section-list';
import { AccessibilitySection } from '../sections/accessibility';
import { BrandSection } from '../sections/brand';
import { ColorsSection } from '../sections/colors';
import { ComponentsSection } from '../sections/components-board';
import { ContrastSection } from '../sections/contrast';
import { DevicesSection } from '../sections/devices';
import { ExportSection } from '../sections/export';
import { GallerySection } from '../sections/gallery';
import { LogoSection } from '../sections/logo/logo-section';
import { ShapesSection } from '../sections/shapes';
import { TemplatesSection } from '../sections/templates';
import { TypographySection } from '../sections/typography';

/**
 * The live gallery pulls in the component gallery's pages; load them only when
 * opened. Its own Suspense boundary keeps the wait inside the section area:
 * the next one up wraps the whole split, sidebar and top bar included.
 */
const LiveComponentsSection = lazy(() => import('../sections/live-components'));

function SectionLoading() {
  return (
    <div class="flex h-full items-center justify-center text-ink-muted">
      <Spinner />
    </div>
  );
}

/**
 * The views the Preview menu opens beside the studio start their own feature
 * tours, whose cards float over the studio's controls. The tours are not what
 * a preview is for, so they stay hidden while the studio is open.
 */
const HIDE_FEATURE_TOURS = [
  '[data-tour-popover]',
  '[data-tour-highlight]',
  '[data-tour-beacon]',
  '[data-tour-hint]',
]
  .map((selector) => `${selector}{display:none!important}`)
  .join('');

/**
 * The studio on computers and tablets: sections on the left, the selected
 * section's controls in the middle, and whatever the Preview menu opens in
 * the app's own split to the right. Narrow panes overlay the section list.
 */
export function StudioView() {
  const params = useParams<{ section?: string }>();
  const navigate = useNavigate();
  const section = (): SectionId =>
    isSectionId(params.section) ? params.section : DEFAULT_SECTION;
  const select = (id: SectionId) =>
    fireAndForget(
      navigate(`/${BRANDING_STUDIO_PATH}/${id}`),
      'branding-studio'
    );

  return (
    <SplitPanel.Root>
      <SplitPanel.Body>
        <style>{HIDE_FEATURE_TOURS}</style>
        <ViewShell.Root
          asidePreferenceKey="branding-studio"
          resizable
          aside={{ preserveDuringResize: false }}
          main={{ preferredWidth: 900 }}
          data-branding-studio
        >
          <ViewShell.Aside>
            <StudioSidebar active={section()} onSelect={select} />
          </ViewShell.Aside>
          <ViewShell.Main>
            <StudioTopBar onSelectSection={select} />
            <div class="relative min-h-0 flex-1">
              <Switch>
                <Match when={section() === 'gallery'}>
                  <GallerySection />
                </Match>
                <Match when={section() === 'brand'}>
                  <BrandSection />
                </Match>
                <Match when={section() === 'logo'}>
                  <LogoSection />
                </Match>
                <Match when={section() === 'colors'}>
                  <ColorsSection />
                </Match>
                <Match when={section() === 'typography'}>
                  <TypographySection />
                </Match>
                <Match when={section() === 'shapes'}>
                  <ShapesSection />
                </Match>
                <Match when={section() === 'contrast'}>
                  <ContrastSection />
                </Match>
                <Match when={section() === 'accessibility'}>
                  <AccessibilitySection />
                </Match>
                <Match when={section() === 'components'}>
                  <ComponentsSection />
                </Match>
                <Match when={section() === 'live'}>
                  <Suspense fallback={<SectionLoading />}>
                    <LiveComponentsSection />
                  </Suspense>
                </Match>
                <Match when={section() === 'devices'}>
                  <DevicesSection />
                </Match>
                <Match when={section() === 'templates'}>
                  <TemplatesSection />
                </Match>
                <Match when={section() === 'export'}>
                  <ExportSection />
                </Match>
              </Switch>
            </div>
          </ViewShell.Main>
        </ViewShell.Root>
      </SplitPanel.Body>
    </SplitPanel.Root>
  );
}
