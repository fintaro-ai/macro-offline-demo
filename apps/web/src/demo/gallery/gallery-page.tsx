/**
 * The demo gallery (`#/demo-gallery`, opened by `?demo-gallery` or from the
 * demo controls): one page that lists every UI kit variant, brand, colour
 * mode, logo header and start the demo offers (`cards.ts`) as cards with a
 * desktop and a phone screenshot, a short description, Open (exactly that
 * combination, in a new tab) and Copy link, or as a list of plain rows with
 * a small thumbnail (`view-list.tsx`). Filters by interface, brand, colour
 * mode and device; German and English.
 *
 * Built from `@ui` (Card raised, Item rows, Tabs, Button). The screenshots come from
 * `scripts/gallery-shots.ts` through `public/demo-gallery/manifest.json`; a
 * card without one shows a neutral placeholder.
 */
import { dismissBootShell } from '@app/components/app/boot-shell';
import {
  interfaceLanguage,
  interfaceLanguageReady,
  type Language,
  setInterfaceLanguage,
  t,
} from '@app/lib/i18n';
import { nativeLanguageName } from '@app/lib/i18n/languages';
import { isMobile } from '@core/mobile/isMobile';
import { fireAndForget } from '@core/util/fireAndForget';
import ArrowSquareOutIcon from '@icon/system/regular/arrow-square-out.svg';
import LinkIcon from '@icon/system/regular/link.svg';
import { Navigate } from '@solidjs/router';
import {
  Badge,
  buttonClasses,
  Card,
  ConfirmDialog,
  CopyButton,
  cn,
  type TabOption,
  Tabs,
} from '@ui';
import {
  createMemo,
  createSignal,
  For,
  type JSX,
  onCleanup,
  onMount,
  Show,
} from 'solid-js';
import { createStore } from 'solid-js/store';
import { INTERFACE_LANGUAGE_KEY } from '../lifecycle';
import { DEMO_MODE } from '../mode';
import { demoKitOffered } from '../settings/access';
import { DEMO_TOOLS } from '../tools';
import { resetDemoData } from '../ui/actions';
import {
  adoptStoredInterfaceLanguage,
  followStoredInterfaceLanguage,
} from '../variants/page-language';
import {
  ALL_FILTER,
  BRAND_LABELS,
  cardText,
  DEVICE_LABELS,
  filterCards,
  GALLERY_BRAND_IDS,
  GALLERY_BRANDS,
  GALLERY_CARDS,
  GALLERY_DEVICES,
  GALLERY_SECTIONS,
  GALLERY_THEMES,
  GALLERY_UIS,
  type GalleryBrand,
  type GalleryCard,
  type GalleryDevice,
  type GalleryFilter,
  type GallerySection,
  galleryLink,
  SECTION_LABELS,
  shownDevices,
  THEME_LABELS,
  uiLabel,
} from './cards';
import { EMPTY_MANIFEST, type GalleryManifest, shotFor } from './manifest';
import { galleryAllowed, galleryLinked } from './request';
import { createScrollSpy } from './scroll-spy';
import { loadManifest, Shot } from './shot';
import { ViewGrid, ViewListRow } from './view-list';
import { ViewSection } from './view-section';
import {
  defaultViewPrefs,
  GALLERY_VIEW_KEY,
  joinTitle,
  matchesQuery,
  presentSections,
  readViewPrefs,
  type ThumbLayout,
  thumbLayout,
  toggleCollapsed,
  type ViewSize,
  writeViewPrefs,
} from './view-state';
import {
  ViewTabs,
  ViewToolbar,
  viewButtonSize,
  viewTabsSize,
} from './view-toolbar';

/** How long the page waits for the messages of a language it switched to. */
const LANGUAGE_WAIT_MS = 600;

/** The languages the gallery offers; its links carry the one shown. */
const GALLERY_LANGUAGES: readonly Language[] = ['de', 'en'];

/** The language the gallery shows and its links ask for. */
function galleryLanguage(): Language {
  return interfaceLanguage() === 'de' ? 'de' : 'en';
}

function chooseLanguage(language: Language): void {
  setInterfaceLanguage(language);
  try {
    localStorage.setItem(INTERFACE_LANGUAGE_KEY, language);
  } catch {
    // Without storage the language holds for this page.
  }
}

function allOption<T extends string>(
  labelKey: Parameters<typeof t>[0]
): TabOption<T | 'all'> {
  return { value: 'all', label: t(labelKey) };
}

type GalleryEntryProps = {
  card: GalleryCard;
  manifest: GalleryManifest;
  devices: readonly GalleryDevice[];
  layout: ThumbLayout;
};

/** What specs find a card or a list row by. */
function entryAttrs(card: GalleryCard): Record<string, string> {
  return {
    'data-gallery-card': card.id,
    'data-gallery-ui': card.ui,
    'data-gallery-brand': card.brand,
    'data-gallery-theme': card.theme,
  };
}

function entryTitle(card: GalleryCard): string {
  return joinTitle(t(cardText(card).title), t(BRAND_LABELS[card.brand]));
}

function GalleryShot(props: {
  card: GalleryCard;
  manifest: GalleryManifest;
  device: GalleryDevice;
  class?: string;
  thumbnail?: boolean;
}) {
  return (
    <Shot
      shot={shotFor(
        props.manifest,
        props.card.id,
        props.device,
        galleryLanguage()
      )}
      device={props.device}
      thumbnail={props.thumbnail}
      class={props.class}
      alt={t('demoGallery.shotAlt', {
        title: entryTitle(props.card),
        device: t(DEVICE_LABELS[props.device]),
      })}
    />
  );
}

/** The interface (outside the kits' own section) and the colour mode. */
function GalleryBadges(props: { card: GalleryCard }) {
  return (
    <>
      <Show when={props.card.section !== 'kits'}>
        <Badge variant="outline" size="xs">
          {t(uiLabel(props.card.ui).label)}
        </Badge>
      </Show>
      <Badge variant="secondary" size="xs">
        {t(THEME_LABELS[props.card.theme])}
      </Badge>
    </>
  );
}

/** Copy link, then Open: exactly the card's combination, in a new tab. */
function GalleryActions(props: { card: GalleryCard }) {
  const link = () => galleryLink(location.href, props.card, galleryLanguage());
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link());
      return true;
    } catch {
      return false;
    }
  };
  return (
    <>
      <CopyButton
        variant="ghost"
        size={viewButtonSize()}
        icon={<LinkIcon class="size-3.5" />}
        data-gallery-copy
        onClick={copy}
      >
        {t('demoGallery.copyLink')}
      </CopyButton>
      <a
        href={link()}
        target="_blank"
        rel="noopener"
        data-gallery-open
        class={buttonClasses({ variant: 'accent', size: viewButtonSize() })}
      >
        <ArrowSquareOutIcon class="size-3.5" />
        {t('demoGallery.open')}
      </a>
    </>
  );
}

function GalleryCardView(props: GalleryEntryProps) {
  const both = () => props.devices.length > 1;
  return (
    <Card variant="raised" {...entryAttrs(props.card)}>
      <Card.Media class="p-3 pb-0">
        <div
          class={cn(
            'grid items-start gap-2',
            both() ? 'grid-cols-[1fr_22%]' : 'grid-cols-1',
            !both() && props.devices[0] === 'phone' && 'mx-auto w-2/5'
          )}
        >
          <For each={props.devices}>
            {(device) => (
              <GalleryShot
                card={props.card}
                manifest={props.manifest}
                device={device}
              />
            )}
          </For>
        </div>
      </Card.Media>
      <Card.Header>
        <Card.Title>{entryTitle(props.card)}</Card.Title>
        <Card.Description class={cn(props.layout.terse && 'sr-only')}>
          {t(cardText(props.card).hint)}
        </Card.Description>
        <div class="flex flex-wrap gap-1 pt-1">
          <GalleryBadges card={props.card} />
        </div>
      </Card.Header>
      <Card.Footer class="mt-auto flex-wrap justify-end">
        <GalleryActions card={props.card} />
      </Card.Footer>
    </Card>
  );
}

/**
 * A card as a row of the list: one small thumbnail (the desktop shot, or the
 * phone's when the device filter asks for phones only), the title and its
 * marks, the hint on one line, and the card's actions.
 */
function GalleryListRow(props: GalleryEntryProps) {
  const device = (): GalleryDevice => props.devices[0] ?? 'desktop';
  return (
    <ViewListRow
      attrs={entryAttrs(props.card)}
      thumbnail={
        <GalleryShot
          card={props.card}
          manifest={props.manifest}
          device={device()}
          thumbnail
          class={cn(
            'shrink-0 rounded-md',
            device() === 'desktop' ? 'w-20' : 'w-6'
          )}
        />
      }
      title={
        <span class="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
          {entryTitle(props.card)}
          <GalleryBadges card={props.card} />
        </span>
      }
      hint={t(cardText(props.card).hint)}
      actions={<GalleryActions card={props.card} />}
    />
  );
}

/** A labelled filter group: the name says what its options pick. */
function FilterGroup(props: { label: string; children: JSX.Element }) {
  return (
    <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
      <span class="text-xs font-medium text-ink-muted">{props.label}</span>
      {props.children}
    </div>
  );
}

function GalleryPage() {
  const [filter, setFilter] = createStore<GalleryFilter>({ ...ALL_FILTER });
  const [query, setQuery] = createSignal('');
  const [manifest, setManifest] = createSignal<GalleryManifest>(EMPTY_MANIFEST);
  const [prefs, setPrefs] = createStore(readViewPrefs(GALLERY_VIEW_KEY));
  const [confirmingReset, setConfirmingReset] = createSignal(false);
  const [resetting, setResetting] = createSignal(false);
  onMount(() => {
    let live = true;
    onCleanup(() => {
      live = false;
    });
    const read = async () => {
      const loaded = await loadManifest();
      if (live) setManifest(loaded);
    };
    fireAndForget(read(), 'demo-gallery-manifest');
  });

  const savePrefs = () =>
    writeViewPrefs(GALLERY_VIEW_KEY, {
      size: prefs.size,
      collapsed: [...prefs.collapsed],
    });
  const setSize = (size: ViewSize) => {
    setPrefs('size', size);
    savePrefs();
  };
  const toggleSection = (section: string) => {
    setPrefs('collapsed', toggleCollapsed(prefs.collapsed, section));
    savePrefs();
  };

  const searchText = (card: GalleryCard) =>
    [
      t(cardText(card).title),
      t(cardText(card).hint),
      t(BRAND_LABELS[card.brand]),
      t(THEME_LABELS[card.theme]),
      t(uiLabel(card.ui).label),
    ].join(' ');
  const brandOffered = (brand: GalleryBrand) =>
    demoKitOffered(GALLERY_BRAND_IDS[brand]);
  const cards = createMemo(() =>
    filterCards(GALLERY_CARDS, filter).filter(
      (card) =>
        brandOffered(card.brand) && matchesQuery(searchText(card), query())
    )
  );
  const devices = () => shownDevices(filter);
  const activeFilters = () =>
    [filter.ui, filter.brand, filter.theme, filter.device].filter(
      (value) => value !== 'all'
    ).length;
  const compact = () => isMobile();
  const layout = () => thumbLayout(prefs.size, compact());
  const sections = createMemo(() =>
    presentSections(
      GALLERY_SECTIONS,
      cards().map((card) => card.section)
    )
  );
  const cardsOf = (section: GallerySection) =>
    cards().filter((card) => card.section === section);
  // A search shows its matches in every section, folded or not.
  const folded = (section: string) =>
    query().trim() === '' && prefs.collapsed.includes(section);

  let page: HTMLElement | undefined;
  let bar: HTMLElement | undefined;
  const spy = createScrollSpy({
    bar: () => bar,
    sections,
    element: (id) =>
      page?.querySelector<HTMLElement>(`[data-view-section="${id}"]`),
  });
  const chips = () =>
    sections().map((section) => ({
      id: section,
      label: t(SECTION_LABELS[section].label),
      count: cardsOf(section).length,
    }));
  const allCollapsed = () =>
    sections().length > 0 && sections().every((section) => folded(section));
  const toggleAll = () => {
    setPrefs('collapsed', allCollapsed() ? [] : [...sections()]);
    savePrefs();
  };
  /** Back to the default view: filters, search, size, folds and the top. */
  const resetView = () => {
    const fresh = defaultViewPrefs();
    setFilter({ ...ALL_FILTER });
    setQuery('');
    setPrefs({ size: fresh.size, collapsed: fresh.collapsed });
    savePrefs();
    spy.reset();
    if (page) page.scrollTop = 0;
  };
  const resetDemo = async () => {
    setResetting(true);
    try {
      await resetDemoData();
    } finally {
      setResetting(false);
      setConfirmingReset(false);
    }
  };

  const uiOptions = () => [
    allOption<string>('demoGallery.filterAll'),
    ...GALLERY_UIS.map((ui) => ({ value: ui, label: t(uiLabel(ui).label) })),
  ];
  const brandOptions = () => [
    allOption<(typeof GALLERY_BRANDS)[number]>('demoGallery.filterAll'),
    ...GALLERY_BRANDS.filter(brandOffered).map((brand) => ({
      value: brand,
      label: t(BRAND_LABELS[brand]),
    })),
  ];
  const themeOptions = () => [
    allOption<(typeof GALLERY_THEMES)[number]>('demoGallery.filterAll'),
    ...GALLERY_THEMES.map((theme) => ({
      value: theme,
      label: t(THEME_LABELS[theme]),
    })),
  ];
  const deviceOptions = () => [
    allOption<GalleryDevice>('demoGallery.deviceBoth'),
    ...GALLERY_DEVICES.map((device) => ({
      value: device,
      label: t(DEVICE_LABELS[device]),
    })),
  ];
  const languageOptions = () =>
    GALLERY_LANGUAGES.map((language) => ({
      value: language,
      label: nativeLanguageName(language),
    }));

  const filters = () => (
    <div
      data-gallery-filters
      class="flex flex-wrap items-center gap-x-4 gap-y-2"
    >
      <FilterGroup label={t('demoGallery.filterUi')}>
        <ViewTabs
          label={t('demoGallery.filterUi')}
          options={uiOptions()}
          value={filter.ui}
          onChange={(ui) => setFilter('ui', ui)}
          wrap
        />
      </FilterGroup>
      <FilterGroup label={t('demoGallery.filterBrand')}>
        <ViewTabs
          label={t('demoGallery.filterBrand')}
          options={brandOptions()}
          value={filter.brand}
          onChange={(brand) => setFilter('brand', brand)}
          wrap
        />
      </FilterGroup>
      <FilterGroup label={t('demoGallery.filterTheme')}>
        <ViewTabs
          label={t('demoGallery.filterTheme')}
          options={themeOptions()}
          value={filter.theme}
          onChange={(theme) => setFilter('theme', theme)}
          wrap
        />
      </FilterGroup>
      <FilterGroup label={t('demoGallery.filterDevice')}>
        <ViewTabs
          label={t('demoGallery.filterDevice')}
          options={deviceOptions()}
          value={filter.device}
          onChange={(device) => setFilter('device', device)}
          wrap
        />
      </FilterGroup>
    </div>
  );

  return (
    <main
      data-demo-gallery
      ref={(element) => {
        page = element;
      }}
      class="fixed inset-0 overflow-y-auto bg-panel text-ink [overflow-anchor:none]"
    >
      <div class="mx-auto flex max-w-7xl flex-col gap-6 px-4 pt-[calc(env(safe-area-inset-top,0px)+1.5rem)] pb-[calc(env(safe-area-inset-bottom,0px)+3rem)] sm:px-6">
        <header class="flex flex-wrap items-start justify-between gap-3">
          <div class="flex min-w-0 max-w-2xl flex-col gap-1">
            <h1 class="text-xl font-semibold leading-7">
              {t('demoGallery.title')}
            </h1>
            <p class="text-sm leading-5 text-ink-muted">
              {t('demoGallery.intro')}
            </p>
          </div>
          <Tabs
            aria-label={t('demoGallery.language')}
            options={languageOptions()}
            value={galleryLanguage()}
            onChange={chooseLanguage}
            size={viewTabsSize()}
          />
        </header>

        <ViewToolbar
          view="gallery"
          class="-mx-4 px-4 pt-3 sm:-mx-6 sm:px-6"
          ref={(element) => {
            bar = element;
          }}
          compact={compact()}
          query={query()}
          onQuery={setQuery}
          searchLabel={t('demoGallery.search')}
          size={prefs.size}
          onSize={setSize}
          countText={t('demoGallery.count', { count: cards().length })}
          chips={chips()}
          active={spy.active()}
          onJump={spy.jump}
          onResetView={resetView}
          onResetDemo={() => setConfirmingReset(true)}
          allCollapsed={allCollapsed()}
          onToggleAll={toggleAll}
          filters={filters()}
          activeFilters={activeFilters()}
        />

        <Show
          when={cards().length > 0}
          fallback={
            <p class="py-12 text-center text-sm text-ink-muted">
              {t('demoGallery.empty')}
            </p>
          }
        >
          {/* Stable section ids and GALLERY_CARDS objects: a filter change
              keeps the cards that stay mounted (images, copy state). */}
          <For each={GALLERY_SECTIONS}>
            {(section) => {
              const list = createMemo(() => cardsOf(section));
              return (
                <Show when={list().length > 0}>
                  <ViewSection
                    id={section}
                    headingId={`demo-gallery-${section}`}
                    attrs={{ 'data-gallery-section': section }}
                    title={t(SECTION_LABELS[section].label)}
                    hint={t(SECTION_LABELS[section].hint)}
                    count={list().length}
                    collapsed={folded(section)}
                    active={spy.active() === section}
                    onToggle={() => toggleSection(section)}
                  >
                    <ViewGrid
                      layout={layout()}
                      attrs={{ 'data-gallery-grid': '' }}
                    >
                      <For each={list()}>
                        {(card) => (
                          <Show
                            when={layout().list}
                            fallback={
                              <GalleryCardView
                                card={card}
                                manifest={manifest()}
                                devices={devices()}
                                layout={layout()}
                              />
                            }
                          >
                            <GalleryListRow
                              card={card}
                              manifest={manifest()}
                              devices={devices()}
                              layout={layout()}
                            />
                          </Show>
                        )}
                      </For>
                    </ViewGrid>
                  </ViewSection>
                </Show>
              );
            }}
          </For>
        </Show>
      </div>
      <ConfirmDialog
        open={confirmingReset()}
        onOpenChange={setConfirmingReset}
        title={t('demo.resetConfirmTitle')}
        body={t('demo.resetConfirmBody')}
        confirmLabel={t('demo.resetConfirm')}
        cancelLabel={t('demo.cancel')}
        tone="danger"
        pending={resetting()}
        onConfirm={() => fireAndForget(resetDemo(), 'demo-gallery-reset')}
      />
    </main>
  );
}

/**
 * The route view: the gallery for a `?demo-gallery` page or with
 * `?demo-tools`, else `/home`. Like a variant's page it follows the stored
 * interface language and keeps the boot shell up until those messages load.
 */
export function GalleryRouteView() {
  const allowed = galleryAllowed({
    demoMode: DEMO_MODE,
    tools: DEMO_TOOLS,
    linked: galleryLinked(),
  });
  const switched = allowed && adoptStoredInterfaceLanguage();
  const [languageReady, setLanguageReady] = createSignal(!switched);
  onMount(() => {
    if (!allowed) return;
    onCleanup(followStoredInterfaceLanguage());
    if (!switched) {
      dismissBootShell();
      return;
    }
    let live = true;
    onCleanup(() => {
      live = false;
    });
    const showOnceLoaded = async () => {
      await interfaceLanguageReady(LANGUAGE_WAIT_MS);
      if (!live) return;
      setLanguageReady(true);
      dismissBootShell();
    };
    fireAndForget(showOnceLoaded(), 'demo-gallery-language');
  });
  return (
    <Show when={allowed} fallback={<Navigate href="/home" />}>
      <Show when={languageReady()}>
        <GalleryPage />
      </Show>
    </Show>
  );
}
