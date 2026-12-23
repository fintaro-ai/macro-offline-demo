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
import { ViewGrid, ViewListRow } from '../../../gallery/view-list';
import {
  DEFAULT_THUMB_SIZE,
  readViewPrefs,
  STUDIO_GALLERY_VIEW_KEY,
  thumbLayout,
  writeViewPrefs,
} from '../../../gallery/view-state';
import { ViewTabs } from '../../../gallery/view-toolbar';
import { demoKitOffered } from '../../../settings/access';
import { demoWorkspaceThemeCovers } from '../../../workspace-theme/state';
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
import { KitCard, KitCardMenu, KitRow } from '../components/kit-card';
import { StudioPage, StudioSection } from '../components/studio-page';
import { useStudioUi } from '../context';
import { sectionById } from '../section-list';
import { CreateBrand } from './create-brand';

/** The gallery's two layouts: cards, or one row per brand. */
type GalleryLayout = 'cards' | 'list';

/** The brands' cards, or their rows in the demo views' list. */
function KitGrid(props: { layout: GalleryLayout; children: JSX.Element }) {
  return (
    <Show
      when={props.layout === 'list'}
      fallback={
        <div class="grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-3">
          {props.children}
        </div>
      }
    >
      <ViewGrid layout={thumbLayout('list', false)}>{props.children}</ViewGrid>
    </Show>
  );
}

/** A kit as a card or as a row, as the gallery's layout says. */
function KitEntry(
  props: Parameters<typeof KitCard>[0] & { layout: GalleryLayout }
) {
  return (
    <Show when={props.layout === 'list'} fallback={<KitCard {...props} />}>
      <KitRow {...props} />
    </Show>
  );
}

/** A gallery card with the actions that apply to its kit. */
function GalleryKit(props: { kit: BrandKit; layout: GalleryLayout }) {
  const ui = useStudioUi();
  const custom = () => !ui.studio.isPreset(props.kit.id);
  const edited = () => ui.studio.isEdited(props.kit.id);
  return (
    <KitEntry
      layout={props.layout}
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

/** A built-in app theme's colours: a text line and its key swatches. */
function ThemePreview(props: { theme: ThemeV3; class?: string }) {
  return (
    <div
      aria-hidden="true"
      data-theme-light={String(props.theme.mode === 'light')}
      style={themeCssVars(props.theme)}
      class={cn('flex flex-col justify-between bg-page text-ink', props.class)}
    >
      <span class="h-1.5 w-2/3 rounded-full bg-ink/60" />
      <span class="flex items-center gap-1">
        <span class="h-3 w-8 rounded-full bg-accent" />
        <span class="size-3 rounded-full bg-panel ring-1 ring-edge" />
        <span class="size-3 rounded-full bg-success" />
        <span class="size-3 rounded-full bg-failure" />
      </span>
    </div>
  );
}

/** Use the theme, or Active for the one on screen. */
function ThemeApply(props: { theme: ThemeV3 }) {
  const active = () => currentThemeId() === props.theme.id;
  const use = () => {
    pinTheme(props.theme);
    applyTheme(props.theme.id);
    toast.success(t('brandingStudio.themeApplied', { name: props.theme.name }));
  };
  return (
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
  );
}

/** One built-in app theme, shown in its own colors. */
function ThemeCard(props: { theme: ThemeV3 }) {
  const active = () => currentThemeId() === props.theme.id;
  return (
    <article
      aria-label={props.theme.name}
      data-theme-id={props.theme.id}
      class={cn(
        'flex min-w-0 flex-col overflow-hidden rounded-xl border bg-panel',
        active() ? 'border-accent ring-1 ring-accent' : 'border-edge-muted'
      )}
    >
      <ThemePreview theme={props.theme} class="h-16 p-2.5" />
      <div class="flex items-center justify-between gap-2 p-3">
        <Tooltip label={props.theme.name} as="span" class="min-w-0">
          <span class="truncate text-sm text-ink">{props.theme.name}</span>
        </Tooltip>
        <ThemeApply theme={props.theme} />
      </div>
    </article>
  );
}

/**
 * One built-in app theme as a row of the list. Its preview is drawn at
 * twice the thumbnail's size and scaled down, as a kit row's: at 80px the
 * swatch row does not fit and its circles squeeze into ovals.
 */
function ThemeRow(props: { theme: ThemeV3 }) {
  return (
    <ViewListRow
      attrs={{ 'data-theme-id': props.theme.id }}
      current={currentThemeId() === props.theme.id}
      thumbnail={
        <div class="h-12 w-20 shrink-0 overflow-hidden rounded-md border border-edge-muted">
          <ThemePreview
            theme={props.theme}
            class="h-24 w-40 origin-top-left scale-50 p-2.5"
          />
        </div>
      }
      title={props.theme.name}
      actions={<ThemeApply theme={props.theme} />}
    />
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
      .filter(demoKitOffered)
      .map((id) => ui.studio.kit(id))
      .filter((kit): kit is BrandKit => kit !== undefined);
  const original = createMemo(() => ui.studio.kits().find(isOriginalKit));
  const custom = createMemo(() =>
    ui.studio
      .kits()
      .filter((kit) => !ui.studio.isPreset(kit.id) && !isOriginalKit(kit))
  );

  const [creating, setCreating] = createSignal(false);

  // Cards or one row per brand; remembered with the demo's other views.
  const [layout, setLayout] = createSignal<GalleryLayout>(
    readViewPrefs(STUDIO_GALLERY_VIEW_KEY).size === 'list' ? 'list' : 'cards'
  );
  const chooseLayout = (next: GalleryLayout) => {
    setLayout(next);
    writeViewPrefs(STUDIO_GALLERY_VIEW_KEY, {
      size: next === 'list' ? 'list' : DEFAULT_THUMB_SIZE,
      collapsed: [],
    });
  };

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
          <ViewTabs
            label={t('brandingStudio.galleryLayout')}
            options={[
              { value: 'cards', label: t('brandingStudio.galleryCards') },
              { value: 'list', label: t('brandingStudio.galleryList') },
            ]}
            value={layout()}
            onChange={chooseLayout}
          />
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
          <KitGrid layout={layout()}>
            <For each={presetGroup('kira')}>
              {(kit) => <GalleryKit kit={kit} layout={layout()} />}
            </For>
          </KitGrid>
        </StudioSection>

        <Show when={original()}>
          {(kit) => (
            <StudioSection title={t('brandingStudio.galleryOriginal')}>
              <KitGrid layout={layout()}>
                <KitEntry
                  layout={layout()}
                  kit={kit()}
                  active={
                    ui.studio.activeKit().id === kit().id &&
                    !demoWorkspaceThemeCovers(kit().id)
                  }
                  onApply={() => applyKit(ui, kit())}
                />
              </KitGrid>
            </StudioSection>
          )}
        </Show>

        <StudioSection title={GROUP_LABELS.brands()}>
          <KitGrid layout={layout()}>
            <For each={presetGroup('brands')}>
              {(kit) => <GalleryKit kit={kit} layout={layout()} />}
            </For>
          </KitGrid>
        </StudioSection>

        <StudioSection title={GROUP_LABELS.demoCompanies()}>
          <KitGrid layout={layout()}>
            <For each={presetGroup('demoCompanies')}>
              {(kit) => <GalleryKit kit={kit} layout={layout()} />}
            </For>
          </KitGrid>
        </StudioSection>

        <StudioSection
          title={GROUP_LABELS.examples()}
          description={t('brandingStudio.galleryExamplesHint')}
        >
          <KitGrid layout={layout()}>
            <For each={presetGroup('examples')}>
              {(kit) => <GalleryKit kit={kit} layout={layout()} />}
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
            <KitGrid layout={layout()}>
              <For each={custom()}>
                {(kit) => <GalleryKit kit={kit} layout={layout()} />}
              </For>
            </KitGrid>
          </Show>
        </StudioSection>

        <StudioSection
          title={t('brandingStudio.galleryThemes')}
          description={t('brandingStudio.galleryThemesHint')}
        >
          <Show
            when={layout() === 'list'}
            fallback={
              <div class="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-3">
                <For each={DEFAULT_THEMES}>
                  {(theme) => <ThemeCard theme={theme} />}
                </For>
              </div>
            }
          >
            <ViewGrid layout={thumbLayout('list', false)}>
              <For each={DEFAULT_THEMES}>
                {(theme) => <ThemeRow theme={theme} />}
              </For>
            </ViewGrid>
          </Show>
        </StudioSection>
      </Show>
    </StudioPage>
  );
}
