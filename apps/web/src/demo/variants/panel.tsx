// The demo controls' section for UI kit variants: one row per variant that
// opens it, and a row for the demo gallery (`../gallery/`), which shows every
// variant, brand and theme. Shown only with `?demo-tools` and the
// `demo-variants` part.
import { t } from '@app/lib/i18n';
import ImagesIcon from '@icon/system/regular/images.svg';
import WindowsIcon from '@icon/system/regular/squares-four.svg';
import { useNavigate } from '@solidjs/router';
import { NavRow } from '@ui';
import { For } from 'solid-js';
import { GALLERY_ROUTE_PATH } from '../gallery/request';
import { useDemoShell } from '../ui/context';
import { registerDemoPanelSection } from '../ui/extensions';
import { variantsAvailable } from './access';
import { VARIANTS, variantRoutePath } from './registry';

function VariantsSection() {
  const shell = useDemoShell();
  const navigate = useNavigate();
  return (
    <section
      data-demo-variants-section
      aria-labelledby="demo-variants-title"
      class="flex flex-col gap-1"
    >
      <div class="flex flex-col gap-1 px-2 py-1.5">
        <h3 id="demo-variants-title" class="text-sm font-medium text-ink">
          {t('demoVariants.panelTitle')}
        </h3>
        <p class="text-xs leading-5 text-ink-muted">
          {t('demoVariants.panelHint')}
        </p>
      </div>
      <For each={VARIANTS}>
        {(variant) => (
          <NavRow
            class="min-h-8 items-start py-1.5 text-ink touch:min-h-11"
            data-demo-variant={variant.id}
            onClick={() => {
              shell.closePanel();
              navigate(variantRoutePath(variant.id));
            }}
          >
            <WindowsIcon class="mt-0.5 size-4 shrink-0" />
            <span class="flex min-w-0 flex-1 flex-col items-start text-left">
              <span class="whitespace-normal">{t(variant.nameKey)}</span>
              <span class="whitespace-normal text-xs font-normal text-ink-muted">
                {t(variant.hintKey)}
              </span>
            </span>
          </NavRow>
        )}
      </For>
      <NavRow
        class="min-h-8 items-start py-1.5 text-ink touch:min-h-11"
        data-demo-gallery-open
        onClick={() => {
          shell.closePanel();
          navigate(GALLERY_ROUTE_PATH);
        }}
      >
        <ImagesIcon class="mt-0.5 size-4 shrink-0" />
        <span class="flex min-w-0 flex-1 flex-col items-start text-left">
          <span class="whitespace-normal">{t('demoGallery.panelOpen')}</span>
          <span class="whitespace-normal text-xs font-normal text-ink-muted">
            {t('demoGallery.panelOpenHint')}
          </span>
        </span>
      </NavRow>
    </section>
  );
}

/** Puts the section into the demo controls; returns the function that removes it. */
export function registerVariantsPanelSection(): () => void {
  return registerDemoPanelSection({
    id: 'demo-variants',
    order: 660,
    shown: variantsAvailable,
    render: () => <VariantsSection />,
  });
}
