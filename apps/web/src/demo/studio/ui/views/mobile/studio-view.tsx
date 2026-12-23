import { t } from '@app/lib/i18n';
import { MobileHeader } from '@components/app/mobile-header/mobile-header';
import { SplitPanel } from '@components/app/split-panel';
import { toast } from '@core/component/Toast/Toast';
import { Badge, Button, Tabs } from '@ui';
import { createMemo, createSignal, For, Show } from 'solid-js';
import { demoKitOffered } from '../../../../settings/access';
import { demoWorkspaceThemeCovers } from '../../../../workspace-theme/state';
import { contrastMatrix, fixAllPairs, isOriginalKit } from '../../../engine';
import type { BrandKit, ThemeMode } from '../../../engine/types';
import { PRESET_GROUPS } from '../../../presets';
import { applyKit } from '../../actions';
import { ContrastTable } from '../../components/contrast-table';
import { KitMark } from '../../components/kit-logo';
import { DraftActions, ModeSwitch } from '../../components/studio-top-bar';
import { useStudioUi } from '../../context';
import { localized } from '../../kit-text';
import { modeLabel } from '../../labels';
import { FontLibrary } from '../../sections/font-library';
import { changedTokens, countsAsFailing, withTheme } from '../../theme-edits';

/** A brand row: its mark, name, status note, and Apply or Active. */
function PhoneKitRow(props: { kit: BrandKit }) {
  const ui = useStudioUi();
  const active = () =>
    ui.studio.activeKit().id === props.kit.id &&
    !demoWorkspaceThemeCovers(props.kit.id);
  return (
    <li
      class="flex min-h-14 items-center gap-3 px-4 py-2"
      data-kit-id={props.kit.id}
      data-brand-keep
    >
      <span
        class="flex size-9 shrink-0 items-center justify-center rounded-lg"
        style={{
          background: props.kit.themes.light.primary,
          color: props.kit.themes.light.onPrimary,
        }}
      >
        <KitMark kit={props.kit} class="size-5" />
      </span>
      <span class="flex min-w-0 flex-1 flex-col">
        <span class="truncate text-sm text-ink" title={props.kit.name}>
          {props.kit.name}
        </span>
        <Show when={localized(props.kit.statusNote)}>
          {(note) => (
            <span class="truncate text-xs text-ink-muted">{note()}</span>
          )}
        </Show>
      </span>
      <Show
        when={!active()}
        fallback={
          <Badge size="sm" variant="accent">
            {t('brandingStudio.active')}
          </Badge>
        }
      >
        <Button
          size="sm"
          variant="secondary"
          aria-label={t('brandingStudio.applyBrand', { name: props.kit.name })}
          onClick={() => applyKit(ui, props.kit)}
        >
          {t('brandingStudio.apply')}
        </Button>
      </Show>
    </li>
  );
}

/**
 * The studio on phones: switch brands, try fonts from the font library (a
 * tap previews over the app, a second tap or Use picks) and check contrast.
 * Other editing and drawing need a larger screen.
 */
export function StudioPhoneView() {
  const ui = useStudioUi();
  const [allPairs, setAllPairs] = createSignal(false);
  const kits = createMemo(() => {
    const order = [
      ...PRESET_GROUPS.kira,
      ...ui.studio
        .kits()
        .filter(isOriginalKit)
        .map((kit) => kit.id),
      ...PRESET_GROUPS.brands,
      ...PRESET_GROUPS.demoCompanies,
      ...PRESET_GROUPS.examples,
    ];
    const listed = order
      .filter(demoKitOffered)
      .map((id) => ui.studio.kit(id))
      .filter((kit): kit is BrandKit => kit !== undefined);
    const custom = ui.studio.kits().filter((kit) => !order.includes(kit.id));
    return [...listed, ...custom];
  });
  const matrix = createMemo(() => ({
    light: contrastMatrix(ui.kit().themes.light),
    dark: contrastMatrix(ui.kit().themes.dark),
  }));
  const failing = (mode: ThemeMode) =>
    matrix()[mode].filter(countsAsFailing).length;
  const fixAll = (mode: ThemeMode) => {
    const before = ui.kit().themes[mode];
    const after = fixAllPairs(before);
    const count = changedTokens(before, after);
    if (count === 0) return;
    ui.edit((kit) => withTheme(kit, mode, after));
    toast.success(t('brandingStudio.fixedCount', { count }));
  };

  return (
    <SplitPanel.Root>
      <SplitPanel.Body>
        <MobileHeader>
          <MobileHeader.Title label={t('brandingStudio.title')} />
        </MobileHeader>
        <div
          data-branding-studio
          class="h-full min-h-0 overflow-y-auto bg-panel pt-[calc(var(--mobile-content-inset-top,0px)+0.75rem)] pb-[calc(var(--mobile-content-inset-bottom,0px)+2rem)]"
        >
          <div class="flex flex-col gap-6 px-4">
            <p class="text-sm text-ink-muted">
              {t('brandingStudio.phoneHint')}
            </p>
            <ModeSwitch />
            <Show when={ui.hasDraft()}>
              <div class="flex flex-wrap items-center gap-2">
                <DraftActions />
              </div>
            </Show>

            <section
              aria-label={t('brandingStudio.phoneTitle')}
              class="flex flex-col gap-2"
            >
              <h2 class="text-base font-medium text-ink">
                {t('brandingStudio.phoneTitle')}
              </h2>
              <ul class="flex flex-col divide-y divide-edge-muted overflow-hidden rounded-2xl border border-edge-muted bg-panel">
                <For each={kits()}>{(kit) => <PhoneKitRow kit={kit} />}</For>
              </ul>
            </section>

            <section
              aria-label={t('brandingStudio.fontLibrary')}
              class="flex flex-col gap-2"
            >
              <h2 class="text-base font-medium text-ink">
                {t('brandingStudio.fontLibrary')}
              </h2>
              <FontLibrary />
            </section>

            <section
              aria-label={t('brandingStudio.phoneContrast')}
              class="flex flex-col gap-3"
            >
              <h2 class="text-base font-medium text-ink">
                {t('brandingStudio.phoneContrast')}
              </h2>
              <Tabs
                aria-label={t('brandingStudio.phoneContrast')}
                size="sm"
                touch="segmented"
                options={[
                  {
                    value: 'failing',
                    label: t('brandingStudio.phoneHidePairs'),
                  },
                  { value: 'all', label: t('brandingStudio.phoneShowPairs') },
                ]}
                value={allPairs() ? 'all' : 'failing'}
                onChange={(value) => setAllPairs(value === 'all')}
              />
              <For each={['light', 'dark'] as const}>
                {(mode) => (
                  <div class="flex flex-col overflow-hidden rounded-2xl border border-edge-muted bg-panel">
                    <div class="flex items-center justify-between gap-2 border-b border-edge-muted px-3 py-2">
                      <span class="text-sm font-medium text-ink">
                        {modeLabel(mode)}
                      </span>
                      <Show
                        when={failing(mode) > 0}
                        fallback={
                          <span class="text-xs text-success-ink">
                            {t('brandingStudio.allPass')}
                          </span>
                        }
                      >
                        <Button
                          size="sm"
                          variant="primary"
                          disabled={!ui.editable()}
                          aria-label={t('brandingStudio.fixAllMode', {
                            mode: modeLabel(mode),
                          })}
                          onClick={() => fixAll(mode)}
                        >
                          {t('brandingStudio.fixAll')}
                        </Button>
                      </Show>
                    </div>
                    <Show
                      when={allPairs() || failing(mode) > 0}
                      fallback={
                        <p class="px-3 py-3 text-sm text-ink-muted">
                          {t('brandingStudio.nothingToFix')}
                        </p>
                      }
                    >
                      <div class="overflow-x-auto">
                        <ContrastTable
                          mode={mode}
                          entries={matrix()[mode]}
                          failingOnly={!allPairs()}
                        />
                      </div>
                    </Show>
                  </div>
                )}
              </For>
            </section>
          </div>
        </div>
      </SplitPanel.Body>
    </SplitPanel.Root>
  );
}
