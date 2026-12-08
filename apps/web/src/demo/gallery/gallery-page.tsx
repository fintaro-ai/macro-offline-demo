/**
 * The demo gallery (`#/demo-gallery`, opened by `?demo-gallery` or from the
 * demo controls): one page that lists every UI kit variant, brand, colour
 * mode, logo header and start the demo offers (`cards.ts`) as cards with a
 * desktop and a phone screenshot, a short description, Open (exactly that
 * combination, in a new tab) and Copy link. Filters by interface, brand,
 * colour mode and device; German and English.
 *
 * Built from `@ui` (Card raised, Tabs, Button). The screenshots come from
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
import { fireAndForget } from '@core/util/fireAndForget';
import ArrowSquareOutIcon from '@icon/system/regular/arrow-square-out.svg';
import LinkIcon from '@icon/system/regular/link.svg';
import { Navigate } from '@solidjs/router';
import {
  Badge,
  buttonClasses,
  Card,
  CopyButton,
  cn,
  type TabOption,
  Tabs,
} from '@ui';
import {
  createMemo,
  createSignal,
  For,
  onCleanup,
  onMount,
  Show,
} from 'solid-js';
import { createStore } from 'solid-js/store';
import { INTERFACE_LANGUAGE_KEY } from '../lifecycle';
import { DEMO_MODE } from '../mode';
import { DEMO_TOOLS } from '../tools';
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
  GALLERY_BRANDS,
  GALLERY_CARDS,
  GALLERY_DEVICES,
  GALLERY_SECTIONS,
  GALLERY_THEMES,
  GALLERY_UIS,
  type GalleryCard,
  type GalleryDevice,
  type GalleryFilter,
  galleryLink,
  SECTION_LABELS,
  shownDevices,
  THEME_LABELS,
  uiLabel,
} from './cards';
import { EMPTY_MANIFEST, type GalleryManifest, shotFor } from './manifest';
import { galleryAllowed, galleryLinked } from './request';
import { loadManifest, Shot } from './shot';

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

function GalleryCardView(props: {
  card: GalleryCard;
  manifest: GalleryManifest;
  devices: readonly GalleryDevice[];
}) {
  const text = () => cardText(props.card);
  const title = () =>
    `${t(text().title)} · ${t(BRAND_LABELS[props.card.brand])}`;
  const link = () => galleryLink(location.href, props.card, galleryLanguage());
  const shot = (device: GalleryDevice) =>
    shotFor(props.manifest, props.card.id, device, galleryLanguage());
  const both = () => props.devices.length > 1;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link());
      return true;
    } catch {
      return false;
    }
  };
  return (
    <Card
      variant="raised"
      data-gallery-card={props.card.id}
      data-gallery-ui={props.card.ui}
      data-gallery-brand={props.card.brand}
      data-gallery-theme={props.card.theme}
    >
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
              <Shot
                shot={shot(device)}
                device={device}
                alt={t('demoGallery.shotAlt', {
                  title: title(),
                  device: t(DEVICE_LABELS[device]),
                })}
              />
            )}
          </For>
        </div>
      </Card.Media>
      <Card.Header>
        <Card.Title>{title()}</Card.Title>
        <Card.Description>{t(text().hint)}</Card.Description>
        <div class="flex flex-wrap gap-1 pt-1">
          <Show when={props.card.section !== 'kits'}>
            <Badge variant="outline" size="xs">
              {t(uiLabel(props.card.ui).label)}
            </Badge>
          </Show>
          <Badge variant="secondary" size="xs">
            {t(THEME_LABELS[props.card.theme])}
          </Badge>
        </div>
      </Card.Header>
      <Card.Footer class="justify-end">
        <CopyButton
          variant="ghost"
          size="sm"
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
          class={buttonClasses({ variant: 'secondary', size: 'sm' })}
        >
          <ArrowSquareOutIcon class="size-3.5" />
          {t('demoGallery.open')}
        </a>
      </Card.Footer>
    </Card>
  );
}

function GalleryPage() {
  const [filter, setFilter] = createStore<GalleryFilter>({ ...ALL_FILTER });
  const [manifest, setManifest] = createSignal<GalleryManifest>(EMPTY_MANIFEST);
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

  const cards = createMemo(() => filterCards(GALLERY_CARDS, filter));
  const devices = () => shownDevices(filter);

  const uiOptions = () => [
    allOption<string>('demoGallery.filterAll'),
    ...GALLERY_UIS.map((ui) => ({ value: ui, label: t(uiLabel(ui).label) })),
  ];
  const brandOptions = () => [
    allOption<(typeof GALLERY_BRANDS)[number]>('demoGallery.filterAll'),
    ...GALLERY_BRANDS.map((brand) => ({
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

  return (
    <main
      data-demo-gallery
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
            size="sm"
          />
        </header>

        <div
          data-gallery-filters
          class="flex flex-wrap items-center gap-x-4 gap-y-2"
        >
          <Tabs
            aria-label={t('demoGallery.filterUi')}
            options={uiOptions()}
            value={filter.ui}
            onChange={(ui) => setFilter('ui', ui)}
            size="sm"
            wrap
          />
          <Tabs
            aria-label={t('demoGallery.filterBrand')}
            options={brandOptions()}
            value={filter.brand}
            onChange={(brand) => setFilter('brand', brand)}
            size="sm"
            wrap
          />
          <Tabs
            aria-label={t('demoGallery.filterTheme')}
            options={themeOptions()}
            value={filter.theme}
            onChange={(theme) => setFilter('theme', theme)}
            size="sm"
            wrap
          />
          <Tabs
            aria-label={t('demoGallery.filterDevice')}
            options={deviceOptions()}
            value={filter.device}
            onChange={(device) => setFilter('device', device)}
            size="sm"
            wrap
          />
          <span data-gallery-count class="text-xs text-ink-subtle">
            {t('demoGallery.count', { count: cards().length })}
          </span>
        </div>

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
              const list = createMemo(() =>
                cards().filter((card) => card.section === section)
              );
              return (
                <Show when={list().length > 0}>
                  <section
                    data-gallery-section={section}
                    aria-labelledby={`demo-gallery-${section}`}
                    class="flex flex-col gap-3"
                  >
                    <div class="flex flex-col gap-0.5">
                      <h2
                        id={`demo-gallery-${section}`}
                        class="text-base font-semibold leading-6"
                      >
                        {t(SECTION_LABELS[section].label)}
                      </h2>
                      <p class="text-sm leading-5 text-ink-muted">
                        {t(SECTION_LABELS[section].hint)}
                      </p>
                    </div>
                    <div class="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                      <For each={list()}>
                        {(card) => (
                          <GalleryCardView
                            card={card}
                            manifest={manifest()}
                            devices={devices()}
                          />
                        )}
                      </For>
                    </div>
                  </section>
                </Show>
              );
            }}
          </For>
        </Show>
      </div>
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
