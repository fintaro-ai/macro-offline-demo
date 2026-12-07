import { t } from '@app/lib/i18n';
import { toast } from '@core/component/Toast/Toast';
import { fireAndForget } from '@core/util/fireAndForget';
import ResetIcon from '@icon/system/regular/arrow-counter-clockwise.svg';
import CopyIcon from '@icon/system/regular/copy.svg';
import DownloadIcon from '@icon/system/regular/download-simple.svg';
import MagicWandIcon from '@icon/system/regular/magic-wand.svg';
import PlusIcon from '@icon/system/regular/plus.svg';
import TrashIcon from '@icon/system/regular/trash.svg';
import UploadIcon from '@icon/system/regular/upload-simple.svg';
import { DEFAULT_THEMES } from '@theme/constants';
import { currentThemeId } from '@theme/signals/themeSignals';
import type { ThemeV3 } from '@theme/types/themeTypes';
import { themeCssVars } from '@theme/utils/themeCssVars';
import { applyTheme, pinTheme } from '@theme/utils/themeUtils';
import { Badge, Button, cn, Dropdown, Tooltip } from '@ui';
import { createMemo, createSignal, For, type JSX, Show } from 'solid-js';
import { isOriginalKit } from '../../engine';
import type { BrandKit } from '../../engine/types';
import { PRESET_GROUPS, type PresetGroup } from '../../presets';
import {
  applyKit,
  deleteKit,
  duplicateKit,
  exportKitJson,
  importKitFile,
} from '../actions';
import { FileButton } from '../components/drop-zone';
import { KitCard, KitCardMenu } from '../components/kit-card';
import { StudioPage, StudioSection } from '../components/studio-page';
import { useStudioUi } from '../context';
import { sectionById } from '../section-list';
import { CreateBrand } from './create-brand';

function KitGrid(props: { children: JSX.Element }) {
  return (
    <div class="grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-3">
      {props.children}
    </div>
  );
}

/** A gallery card with the actions that apply to its kit. */
function GalleryKit(props: { kit: BrandKit }) {
  const ui = useStudioUi();
  const custom = () => !ui.studio.isPreset(props.kit.id);
  const edited = () => ui.studio.isEdited(props.kit.id);
  return (
    <KitCard
      kit={props.kit}
      active={ui.studio.activeKit().id === props.kit.id}
      edited={edited()}
      onApply={() => applyKit(ui, props.kit)}
      menu={
        <KitCardMenu name={props.kit.name}>
          <Dropdown.Item
            onSelect={() => {
              duplicateKit(ui, props.kit);
            }}
          >
            <CopyIcon class="size-4" />
            {t('brandingStudio.duplicate')}
          </Dropdown.Item>
          <Dropdown.Item
            onSelect={() =>
              fireAndForget(exportKitJson(ui, props.kit), 'branding-export')
            }
          >
            <DownloadIcon class="size-4" />
            {t('brandingStudio.exportJson')}
          </Dropdown.Item>
          <Show when={edited()}>
            <Dropdown.Item onSelect={() => ui.studio.reset(props.kit.id)}>
              <ResetIcon class="size-4" />
              {t('brandingStudio.reset')}
            </Dropdown.Item>
          </Show>
          <Show when={custom()}>
            <Dropdown.Item
              onSelect={() =>
                fireAndForget(deleteKit(ui, props.kit), 'branding-delete')
              }
            >
              <TrashIcon class="size-4" />
              {t('brandingStudio.deleteBrandShort')}
            </Dropdown.Item>
          </Show>
        </KitCardMenu>
      }
    />
  );
}

/** One built-in app theme, shown in its own colors. */
function ThemeCard(props: { theme: ThemeV3 }) {
  const active = () => currentThemeId() === props.theme.id;
  const use = () => {
    pinTheme(props.theme);
    applyTheme(props.theme.id);
    toast.success(t('brandingStudio.themeApplied', { name: props.theme.name }));
  };
  return (
    <article
      aria-label={props.theme.name}
      data-theme-id={props.theme.id}
      class={cn(
        'flex min-w-0 flex-col overflow-hidden rounded-xl border bg-panel',
        active() ? 'border-accent ring-1 ring-accent' : 'border-edge-muted'
      )}
    >
      <div
        aria-hidden="true"
        data-theme-light={String(props.theme.mode === 'light')}
        style={themeCssVars(props.theme)}
        class="flex h-16 flex-col justify-between bg-page p-2.5 text-ink"
      >
        <span class="h-1.5 w-2/3 rounded-full bg-ink/60" />
        <span class="flex items-center gap-1">
          <span class="h-3 w-8 rounded-full bg-accent" />
          <span class="size-3 rounded-full bg-panel ring-1 ring-edge" />
          <span class="size-3 rounded-full bg-success" />
          <span class="size-3 rounded-full bg-failure" />
        </span>
      </div>
      <div class="flex items-center justify-between gap-2 p-3">
        <Tooltip label={props.theme.name} as="span" class="min-w-0">
          <span class="truncate text-sm text-ink">{props.theme.name}</span>
        </Tooltip>
        <Show
          when={!active()}
          fallback={
            <Badge size="xs" variant="accent">
              {t('brandingStudio.active')}
            </Badge>
          }
        >
          <Button
            size="xs"
            variant="secondary"
            aria-label={t('brandingStudio.applyTheme', {
              name: props.theme.name,
            })}
            onClick={use}
          >
            {t('brandingStudio.apply')}
          </Button>
        </Show>
      </div>
    </article>
  );
}

const GROUP_LABELS: Record<PresetGroup, () => string> = {
  kira: () => t('brandingStudio.galleryKira'),
  brands: () => t('brandingStudio.galleryBrands'),
  demoCompanies: () => t('brandingStudio.galleryCompanies'),
  examples: () => t('brandingStudio.galleryExamples'),
};

/** Presets, your own brands and every built-in app theme, one click from applied. */
export function GallerySection() {
  const ui = useStudioUi();
  const section = sectionById('gallery');

  const presetGroup = (group: PresetGroup) =>
    PRESET_GROUPS[group]
      .map((id) => ui.studio.kit(id))
      .filter((kit): kit is BrandKit => kit !== undefined);
  const original = createMemo(() => ui.studio.kits().find(isOriginalKit));
  const custom = createMemo(() =>
    ui.studio
      .kits()
      .filter((kit) => !ui.studio.isPreset(kit.id) && !isOriginalKit(kit))
  );

  const [creating, setCreating] = createSignal(false);

  const createBrand = () => {
    const kit = ui.studio.create({ name: t('brandingStudio.newBrandName') });
    ui.studio.activate(kit.id);
    toast.success(t('brandingStudio.kitApplied', { name: kit.name }));
  };

  return (
    <StudioPage
      title={section.label}
      description={section.description}
      actions={
        <>
          <Button
            size="sm"
            variant="primary"
            aria-pressed={creating()}
            onClick={() => setCreating((open) => !open)}
          >
            <MagicWandIcon class="size-4" />
            {t('brandingStudio.createOpen')}
          </Button>
          <Button size="sm" variant="secondary" onClick={createBrand}>
            <PlusIcon class="size-4" />
            {t('brandingStudio.newBrand')}
          </Button>
          <FileButton
            accept="application/json,.json"
            onFile={(file) =>
              fireAndForget(importKitFile(ui, file), 'branding-import')
            }
          >
            <UploadIcon class="size-4" />
            {t('brandingStudio.importJson')}
          </FileButton>
        </>
      }
    >
      <Show
        when={ui.studio.state.status === 'ready'}
        fallback={
          <p class="text-sm text-ink-muted">{t('brandingStudio.loading')}</p>
        }
      >
        <Show when={creating()}>
          <CreateBrand onClose={() => setCreating(false)} />
        </Show>

        <StudioSection
          title={GROUP_LABELS.kira()}
          description={t('brandingStudio.galleryKiraHint')}
        >
          <KitGrid>
            <For each={presetGroup('kira')}>
              {(kit) => <GalleryKit kit={kit} />}
            </For>
          </KitGrid>
        </StudioSection>

        <Show when={original()}>
          {(kit) => (
            <StudioSection title={t('brandingStudio.galleryOriginal')}>
              <KitGrid>
                <KitCard
                  kit={kit()}
                  active={ui.studio.activeKit().id === kit().id}
                  onApply={() => applyKit(ui, kit())}
                />
              </KitGrid>
            </StudioSection>
          )}
        </Show>

        <StudioSection title={GROUP_LABELS.brands()}>
          <KitGrid>
            <For each={presetGroup('brands')}>
              {(kit) => <GalleryKit kit={kit} />}
            </For>
          </KitGrid>
        </StudioSection>

        <StudioSection title={GROUP_LABELS.demoCompanies()}>
          <KitGrid>
            <For each={presetGroup('demoCompanies')}>
              {(kit) => <GalleryKit kit={kit} />}
            </For>
          </KitGrid>
        </StudioSection>

        <StudioSection
          title={GROUP_LABELS.examples()}
          description={t('brandingStudio.galleryExamplesHint')}
        >
          <KitGrid>
            <For each={presetGroup('examples')}>
              {(kit) => <GalleryKit kit={kit} />}
            </For>
          </KitGrid>
        </StudioSection>

        <StudioSection title={t('brandingStudio.galleryCustom')}>
          <Show
            when={custom().length > 0}
            fallback={
              <p class="text-sm text-ink-muted">
                {t('brandingStudio.galleryCustomEmpty')}
              </p>
            }
          >
            <KitGrid>
              <For each={custom()}>{(kit) => <GalleryKit kit={kit} />}</For>
            </KitGrid>
          </Show>
        </StudioSection>

        <StudioSection
          title={t('brandingStudio.galleryThemes')}
          description={t('brandingStudio.galleryThemesHint')}
        >
          <div class="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-3">
            <For each={DEFAULT_THEMES}>
              {(theme) => <ThemeCard theme={theme} />}
            </For>
          </div>
        </StudioSection>
      </Show>
    </StudioPage>
  );
}
