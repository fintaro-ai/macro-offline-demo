/**
 * The overview's Modules section (`overview.tsx`): every part of the app a
 * demo can switch (`settings/parts.ts`, `gallery/module-cards.ts`) as a card
 * with its navigation icon, its name, one line, its screenshot and a switch
 * bound to the same choice as Tailor the demo (`settings/state.ts`), grouped
 * like the parts. A filter keeps All, the modules that are on or those that
 * are off, with a count of how many are on; a part that is off keeps its card,
 * dimmed, so it can be switched on again. Gallery shows cards, List one row
 * per module.
 *
 * On a mouse device a picture held under the pointer for a moment shows a
 * large preview (`HoverCard`); Live there, or a click on the picture, opens
 * the preview dialog, which loads the real module in a device frame
 * (`studio/frame.ts`, `?demo-frame=…&demo-clean#/<route>`). One dialog, so one
 * live frame at a time, removed when the dialog closes. On touch a tap on the
 * picture opens the same preview as a sheet.
 */
import { interfaceLanguage, t } from '@app/lib/i18n';
import type { NavIcon } from '@components/app/sidebar-next/nav-glyph';
import { isTouchDevice } from '@core/mobile/isTouchDevice';
import { Telemetry } from '@macro-inc/observability';
import { createElementSize } from '@solid-primitives/resize-observer';
import {
  Badge,
  Button,
  Card,
  cn,
  Dialog,
  HoverCard,
  type TabOption,
  Tabs,
  ToggleSwitch,
} from '@ui';
import { createMemo, createSignal, For, Show } from 'solid-js';
import { createStore } from 'solid-js/store';
import { Dynamic } from 'solid-js/web';
import {
  type GalleryManifest,
  type GalleryShot,
  type GalleryShotDevice,
  shotFor,
} from '../gallery/manifest';
import {
  countOn,
  filterModules,
  MODULE_STATES,
  MODULE_VIEWS,
  type ModuleCard,
  type ModulePrefs,
  type ModuleState,
  type ModuleView,
  moduleOn,
  offeredModules,
  parseModulePrefs,
} from '../gallery/module-cards';
import { Shot } from '../gallery/shot';
import type { ThumbLayout } from '../gallery/view-state';
import { MODULES_VIEW_KEY } from '../gallery/view-state';
import { ViewTabs, viewButtonSize } from '../gallery/view-toolbar';
import {
  DEMO_PART_GROUP_LABELS,
  DEMO_PART_GROUPS,
  partNeedsReload,
} from '../settings/parts';
import {
  demoChoice,
  demoReloadPending,
  resetDemoChoice,
  setDemoPartShown,
} from '../settings/state';
import { type FrameDevice, frameAddress } from '../studio/frame';
import { DEMO_TOOLS } from '../tools';
import { moduleIcon } from './module-icons';

const STATE_LABELS = {
  all: 'demoOverview.modulesAll',
  on: 'demoOverview.modulesOn',
  off: 'demoOverview.modulesOff',
} as const satisfies Record<ModuleState, string>;

const VIEW_LABELS = {
  gallery: 'demoOverview.modulesGallery',
  list: 'demoOverview.modulesList',
} as const satisfies Record<ModuleView, string>;

function moduleTitle(card: ModuleCard): string {
  return t(card.part.labelKey);
}

/** The words a module is found by, in the interface language. */
export function moduleText(card: ModuleCard): string {
  return [
    t(card.part.labelKey),
    t(card.part.descriptionKey),
    card.part.id,
  ].join(' ');
}

function readPrefs(): ModulePrefs {
  try {
    return parseModulePrefs(localStorage.getItem(MODULES_VIEW_KEY));
  } catch {
    return parseModulePrefs(null);
  }
}

function writePrefs(prefs: ModulePrefs): void {
  try {
    localStorage.setItem(MODULES_VIEW_KEY, JSON.stringify({ v: 1, ...prefs }));
  } catch {
    // Without storage the choice holds for this page only.
  }
}

/**
 * The modules this page offers and the section's own filter: the overview's
 * search (`query`) narrows them, the state filter (All, On, Off) the cards
 * shown, and the view picks gallery or list. Reactive to the choice.
 */
export function createModules(query: () => string) {
  const [prefs, setPrefs] = createStore<ModulePrefs>(readPrefs());
  const offered = offeredModules(DEMO_TOOLS);
  const hidden = () => demoChoice().hidden;
  /** Offered and found by the search: the section's cards in any state. */
  const matching = createMemo(() =>
    filterModules(
      offered,
      { state: 'all', query: query() },
      hidden(),
      moduleText
    )
  );
  /** What the section shows: the matching modules in the chosen state. */
  const visible = createMemo(() =>
    filterModules(
      matching(),
      { state: prefs.state, query: '' },
      hidden(),
      moduleText
    )
  );
  const save = () => writePrefs({ state: prefs.state, view: prefs.view });
  return {
    prefs,
    matching,
    visible,
    total: () => offered.length,
    on: () => countOn(offered, hidden()),
    countIn: (state: ModuleState) =>
      filterModules(matching(), { state, query: '' }, hidden(), moduleText)
        .length,
    setState: (state: ModuleState) => {
      setPrefs('state', state);
      save();
    },
    setView: (view: ModuleView) => {
      setPrefs('view', view);
      save();
    },
    /** Back to All in a gallery (the overview's Reset view). */
    reset: () => {
      setPrefs({ state: 'all', view: 'gallery' });
      save();
    },
  };
}

export type Modules = ReturnType<typeof createModules>;

/** Switches a module from the overview, so a reload reopens the overview. */
function switchModule(card: ModuleCard, shown: boolean): void {
  const span = Telemetry.span('demo.overview_module_switch');
  span.setAttr('module.part', card.part.id);
  span.setAttr('module.shown', shown);
  span.setAttr('module.reload', partNeedsReload(card.part));
  span.end();
  setDemoPartShown(card.part.id, shown, 'overview');
}

function moduleShot(
  card: ModuleCard,
  manifest: GalleryManifest,
  device: GalleryShotDevice
): GalleryShot | undefined {
  if (!card.shot) return undefined;
  const other: GalleryShotDevice = device === 'desktop' ? 'phone' : 'desktop';
  return (
    shotFor(manifest, card.shot, device, interfaceLanguage()) ??
    shotFor(manifest, card.shot, other, interfaceLanguage())
  );
}

/** The module's icon in Macro's square tile. */
function ModuleIcon(props: { icon: NavIcon; class?: string; large?: boolean }) {
  return (
    <span
      aria-hidden="true"
      class={cn(
        'flex shrink-0 items-center justify-center rounded-lg bg-hover text-ink',
        props.large ? 'size-14 rounded-2xl' : 'size-8',
        props.class
      )}
    >
      <Dynamic
        component={props.icon}
        class={props.large ? 'size-7' : 'size-4'}
      />
    </span>
  );
}

/** The module's picture: its screenshot, else its icon large on a tile. */
function ModuleThumb(props: {
  card: ModuleCard;
  manifest: GalleryManifest;
  device: GalleryShotDevice;
  on: boolean;
  class?: string;
}) {
  const shot = () => moduleShot(props.card, props.manifest, props.device);
  const device = () => shot()?.device ?? props.device;
  return (
    <div
      class={cn(
        'w-full transition-[opacity,filter] motion-reduce:transition-none',
        !props.on && 'opacity-50 grayscale',
        props.class
      )}
    >
      <Show
        when={shot()}
        fallback={
          <div
            data-module-icon-tile
            class={cn(
              'flex items-center justify-center rounded-lg border border-edge-muted bg-hover',
              props.device === 'desktop' ? 'aspect-[16/10]' : 'aspect-[390/844]'
            )}
          >
            <ModuleIcon icon={moduleIcon(props.card.part)} large />
          </div>
        }
      >
        {(found) => (
          <Shot
            shot={found()}
            device={device()}
            class={cn(
              device() === 'phone' &&
                props.device === 'desktop' &&
                'mx-auto w-2/5'
            )}
            alt={t('demoGallery.shotAlt', {
              title: moduleTitle(props.card),
              device:
                device() === 'desktop'
                  ? t('demoGallery.deviceDesktop')
                  : t('demoGallery.devicePhone'),
            })}
          />
        )}
      </Show>
    </div>
  );
}

/** What the picture's hover shows: the shot large, and the way to Live. */
function HoverPreview(props: {
  card: ModuleCard;
  manifest: GalleryManifest;
  on: boolean;
  onLive: () => void;
  onOpen: () => void;
}) {
  return (
    <div
      data-module-hover={props.card.part.id}
      class="flex w-[30rem] max-w-full flex-col gap-3"
    >
      <ModuleThumb
        card={props.card}
        manifest={props.manifest}
        device="desktop"
        on={props.on}
      />
      <div class="flex items-start gap-3">
        <ModuleIcon icon={moduleIcon(props.card.part)} />
        <div class="flex min-w-0 flex-1 flex-col gap-0.5">
          <span class="text-sm font-medium text-ink">
            {moduleTitle(props.card)}
          </span>
          <span class="text-xs text-ink-muted">
            {t(props.card.part.descriptionKey)}
          </span>
        </div>
      </div>
      <div class="flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={() => props.onOpen()}>
          {t('demoOverview.modulePreviewOpen')}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          data-module-hover-live
          disabled={!props.card.route || !props.on}
          onClick={() => props.onLive()}
        >
          {t('demoOverview.moduleLiveShow')}
        </Button>
      </div>
    </div>
  );
}

/**
 * The picture as the way into the preview: on a mouse device a hover card
 * (after a short rest) over a button that opens the dialog; on touch only the
 * button, which opens the sheet.
 */
function PreviewTrigger(props: {
  card: ModuleCard;
  manifest: GalleryManifest;
  device: GalleryShotDevice;
  on: boolean;
  /** While the preview dialog is open the hover card stays closed. */
  previewing: boolean;
  onPreview: (card: ModuleCard, live: boolean) => void;
  class?: string;
}) {
  return (
    <HoverCard
      as="button"
      disabled={props.previewing && !isTouchDevice()}
      triggerClass={cn(
        'block w-full rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-edge-focus',
        props.class
      )}
      triggerAriaLabel={t('demoOverview.modulePreview', {
        title: moduleTitle(props.card),
      })}
      triggerOnClick={() => props.onPreview(props.card, false)}
      placement="right-start"
      contentClass="block p-3 text-ink"
      content={
        <HoverPreview
          card={props.card}
          manifest={props.manifest}
          on={props.on}
          onOpen={() => props.onPreview(props.card, false)}
          onLive={() => props.onPreview(props.card, true)}
        />
      }
    >
      <ModuleThumb
        card={props.card}
        manifest={props.manifest}
        device={props.device}
        on={props.on}
      />
    </HoverCard>
  );
}

function ModuleSwitch(props: { card: ModuleCard; on: boolean }) {
  return (
    <ToggleSwitch
      size={isTouchDevice() ? 'lg' : 'sm'}
      class="shrink-0"
      aria-label={moduleTitle(props.card)}
      data-module-switch={props.card.part.id}
      checked={props.on}
      onChange={(value) => switchModule(props.card, value)}
    />
  );
}

/** The hint, with the note that switching reloads where the part needs it. */
function ModuleHint(props: { card: ModuleCard; class?: string }) {
  return (
    <span class={props.class}>
      {t(props.card.part.descriptionKey)}
      <Show when={partNeedsReload(props.card.part)}>
        {' '}
        <span data-module-reload class="text-ink">
          {t('demoSettings.needsReload')}
        </span>
      </Show>
    </span>
  );
}

function ModuleCardView(props: {
  card: ModuleCard;
  manifest: GalleryManifest;
  compact: boolean;
  layout: ThumbLayout;
  on: boolean;
  previewing: boolean;
  onPreview: (card: ModuleCard, live: boolean) => void;
}) {
  return (
    <Card
      variant="raised"
      data-module-card={props.card.part.id}
      data-module-on={props.on ? '' : undefined}
      class={cn(props.layout.row && 'flex-row items-stretch')}
    >
      <Card.Media
        class={cn(
          props.layout.row
            ? 'w-24 shrink-0 bg-transparent p-2 pr-0'
            : 'bg-transparent p-3 pb-0'
        )}
      >
        <PreviewTrigger
          card={props.card}
          manifest={props.manifest}
          device={props.compact ? 'phone' : 'desktop'}
          on={props.on}
          previewing={props.previewing}
          onPreview={props.onPreview}
          class={cn(!props.layout.row && props.compact && 'mx-auto w-3/5')}
        />
      </Card.Media>
      <Card.Header class="flex-1">
        <div class="flex items-start gap-3">
          <Show when={!props.layout.row}>
            <ModuleIcon icon={moduleIcon(props.card.part)} />
          </Show>
          <div class="flex min-w-0 flex-1 flex-col gap-0.5">
            <Card.Title class={cn(!props.on && 'text-ink-muted')}>
              {moduleTitle(props.card)}
            </Card.Title>
            <Card.Description class={cn(props.layout.terse && 'sr-only')}>
              <ModuleHint card={props.card} />
            </Card.Description>
          </div>
          <ModuleSwitch card={props.card} on={props.on} />
        </div>
      </Card.Header>
    </Card>
  );
}

/** One module as a list row: icon, name and hint, a small picture, the switch. */
function ModuleRow(props: {
  card: ModuleCard;
  manifest: GalleryManifest;
  compact: boolean;
  on: boolean;
  previewing: boolean;
  onPreview: (card: ModuleCard, live: boolean) => void;
}) {
  return (
    <div
      data-module-card={props.card.part.id}
      data-module-on={props.on ? '' : undefined}
      class="flex min-h-14 items-center gap-3 px-3 py-2"
    >
      <ModuleIcon icon={moduleIcon(props.card.part)} />
      <div class="flex min-w-0 flex-1 flex-col gap-0.5">
        <span
          class={cn(
            'text-sm font-medium',
            props.on ? 'text-ink' : 'text-ink-muted'
          )}
        >
          {moduleTitle(props.card)}
        </span>
        <ModuleHint card={props.card} class="text-xs text-ink-muted" />
      </div>
      <PreviewTrigger
        card={props.card}
        manifest={props.manifest}
        device="desktop"
        on={props.on}
        previewing={props.previewing}
        onPreview={props.onPreview}
        class={props.compact ? 'w-16 shrink-0' : 'w-28 shrink-0'}
      />
      <ModuleSwitch card={props.card} on={props.on} />
    </div>
  );
}

/** A device frame's size, as the studio's Devices section draws it. */
const FRAME_SIZES: Record<
  'desktop' | 'phone',
  { width: number; height: number }
> = {
  desktop: { width: 1440, height: 900 },
  phone: { width: 390, height: 844 },
};

/** The live module's address: a device frame of this page on the route, without demo chrome. */
export function moduleFrameUrl(device: FrameDevice, route: string): string {
  const url = new URL(frameAddress(device, route, { kit: 'saved' }));
  url.searchParams.set('demo-clean', '');
  return url.href.replace(/demo-clean=(?=&|#|$)/, 'demo-clean');
}

/** The real module in a device frame, scaled to the room it has. */
function LiveFrame(props: {
  card: ModuleCard;
  route: string;
  device: 'desktop' | 'phone';
  onEscape: () => void;
}) {
  const [box, setBox] = createSignal<HTMLElement>();
  const size = createElementSize(box);
  const [loaded, setLoaded] = createSignal(false);
  const frame = () => FRAME_SIZES[props.device];
  const scale = () => {
    const width = size.width ?? 0;
    if (width <= 0) return 0.4;
    const byWidth = width / frame().width;
    if (props.device === 'desktop') return Math.min(1, byWidth);
    return Math.min(1, byWidth, (window.innerHeight * 0.55) / frame().height);
  };
  return (
    <div ref={setBox} class="w-full">
      <div
        data-module-live={props.card.part.id}
        data-loaded={loaded() ? '' : undefined}
        class="relative mx-auto overflow-hidden rounded-xl border border-edge-muted bg-page"
        style={{
          width: `${Math.round(frame().width * scale())}px`,
          height: `${Math.round(frame().height * scale())}px`,
        }}
      >
        <iframe
          title={t('demoOverview.moduleLiveFrame', {
            title: moduleTitle(props.card),
          })}
          src={moduleFrameUrl(props.device, props.route)}
          class="origin-top-left border-0 bg-page"
          style={{
            width: `${frame().width}px`,
            height: `${frame().height}px`,
            transform: `scale(${scale()})`,
          }}
          onLoad={(event) => {
            setLoaded(true);
            // The module takes the focus once it has loaded, so the dialog
            // never sees Escape; an Escape the module leaves unhandled closes it.
            event.currentTarget.contentWindow?.addEventListener(
              'keydown',
              (key) => {
                if (key.key === 'Escape' && !key.defaultPrevented) {
                  props.onEscape();
                }
              }
            );
          }}
        />
        <Show when={!loaded()}>
          <div class="absolute inset-0 flex items-center justify-center bg-page text-sm text-ink-muted">
            {t('demoOverview.moduleLiveLoading')}
          </div>
        </Show>
      </div>
    </div>
  );
}

type PreviewMode = 'shot' | 'live';

/** The preview of one module: its shot large, or the module live. */
function PreviewDialog(props: {
  card: ModuleCard | undefined;
  mode: PreviewMode;
  onMode: (mode: PreviewMode) => void;
  manifest: GalleryManifest;
  compact: boolean;
  on: (card: ModuleCard) => boolean;
  onOpen: (route: string) => void;
  onClose: () => void;
}) {
  const liveAllowed = (card: ModuleCard) =>
    card.route !== undefined && props.on(card);
  const modes = (card: ModuleCard): TabOption<PreviewMode>[] => [
    { value: 'shot', label: t('demoOverview.moduleScreenshot') },
    {
      value: 'live',
      label: t('demoOverview.moduleLive'),
      disabled: !liveAllowed(card),
    },
  ];
  return (
    <Dialog
      open={props.card !== undefined}
      onOpenChange={(open) => {
        if (!open) props.onClose();
      }}
      position="center"
      class={props.compact ? undefined : 'w-[min(64rem,calc(100vw-2rem))]'}
    >
      <Show when={props.card} keyed>
        {(card) => (
          <div
            data-module-preview={card.part.id}
            class="flex flex-col gap-4 p-5"
          >
            <div class="flex items-start gap-3">
              <ModuleIcon icon={moduleIcon(card.part)} />
              <div class="flex min-w-0 flex-1 flex-col gap-0.5">
                <Dialog.Title class="text-base font-semibold text-ink">
                  {moduleTitle(card)}
                </Dialog.Title>
                <Dialog.Description class="text-sm text-ink-muted">
                  <ModuleHint card={card} />
                </Dialog.Description>
              </div>
              <ModuleSwitch card={card} on={props.on(card)} />
            </div>
            <div class="flex flex-wrap items-center gap-3">
              <Tabs
                aria-label={t('demoOverview.modulePreviewMode')}
                options={modes(card)}
                value={liveAllowed(card) ? props.mode : 'shot'}
                onChange={props.onMode}
                size={isTouchDevice() ? 'lg' : 'sm'}
              />
              <Show when={!liveAllowed(card)}>
                <span data-module-live-reason class="text-xs text-ink-muted">
                  {card.route
                    ? t('demoOverview.moduleLiveOff')
                    : t('demoOverview.moduleLiveNone')}
                </span>
              </Show>
            </div>
            <Show
              when={props.mode === 'live' && liveAllowed(card) && card.route}
              fallback={
                <ModuleThumb
                  card={card}
                  manifest={props.manifest}
                  device={props.compact ? 'phone' : 'desktop'}
                  on={props.on(card)}
                  class={props.compact ? 'mx-auto w-3/5' : undefined}
                />
              }
            >
              {(route) => (
                <LiveFrame
                  card={card}
                  route={route()}
                  device={props.compact ? 'phone' : 'desktop'}
                  onEscape={props.onClose}
                />
              )}
            </Show>
            {/* On a phone the footer stays pinned below the sheet's scrolling body. */}
            <Dialog.Footer
              class={cn(
                'flex-wrap justify-end gap-2 border-t-0',
                props.compact ? 'px-5' : 'min-h-0 px-0'
              )}
            >
              <Button
                variant="ghost"
                size={viewButtonSize()}
                onClick={() => props.onClose()}
              >
                {t('demo.close')}
              </Button>
              <Show when={liveAllowed(card) && card.route}>
                {(route) => (
                  <Button
                    variant="secondary"
                    size={viewButtonSize()}
                    data-module-open
                    onClick={() => props.onOpen(route())}
                  >
                    {t('demoOverview.open')}
                  </Button>
                )}
              </Show>
            </Dialog.Footer>
          </div>
        )}
      </Show>
    </Dialog>
  );
}

/** The section's own bar: the state filter, gallery or list, the count, reset. */
function ModuleBar(props: { modules: Modules }) {
  const stateOptions = (): TabOption<ModuleState>[] =>
    MODULE_STATES.map((state) => ({
      value: state,
      label: t(STATE_LABELS[state]),
      count: props.modules.countIn(state),
    }));
  const viewOptions = (): TabOption<ModuleView>[] =>
    MODULE_VIEWS.map((view) => ({ value: view, label: t(VIEW_LABELS[view]) }));
  const hiddenAny = () => props.modules.on() < props.modules.total();
  return (
    <div data-module-bar class="flex flex-wrap items-center gap-x-3 gap-y-2">
      <ViewTabs
        label={t('demoOverview.modulesState')}
        options={stateOptions()}
        value={props.modules.prefs.state}
        onChange={props.modules.setState}
      />
      <ViewTabs
        label={t('demoOverview.modulesView')}
        options={viewOptions()}
        value={props.modules.prefs.view}
        onChange={props.modules.setView}
      />
      <Badge variant="secondary" size="xs" data-module-count>
        {t('demoOverview.modulesActive', {
          count: props.modules.on(),
          total: props.modules.total(),
        })}
      </Badge>
      <Show when={hiddenAny()}>
        <Button
          variant="ghost"
          size={viewButtonSize()}
          data-module-reset
          onClick={() => resetDemoChoice('overview')}
        >
          {t('demoSettings.reset')}
        </Button>
      </Show>
      <Show when={demoReloadPending()}>
        <span role="status" data-module-reloading class="text-xs text-ink">
          {t('demoSettings.reloading')}
        </span>
      </Show>
    </div>
  );
}

export function ModuleSection(props: {
  modules: Modules;
  manifest: GalleryManifest;
  compact: boolean;
  layout: ThumbLayout;
  /** Opens a route in Macro and closes or keeps the window, as cards do. */
  onOpen: (route: string) => void;
}) {
  const [preview, setPreview] = createSignal<ModuleCard>();
  const [mode, setMode] = createSignal<PreviewMode>('shot');
  const hidden = () => demoChoice().hidden;
  const on = (card: ModuleCard) => moduleOn(card, hidden());
  const openPreview = (card: ModuleCard, live: boolean) => {
    if (live) {
      const span = Telemetry.span('demo.overview_module_live');
      span.setAttr('module.part', card.part.id);
      span.end();
    }
    setMode(live ? 'live' : 'shot');
    setPreview(card);
  };
  const groups = () =>
    DEMO_PART_GROUPS.map((group) => ({
      group,
      cards: props.modules.visible().filter((card) => card.group === group),
    })).filter((entry) => entry.cards.length > 0);
  return (
    <div data-module-section class="flex flex-col gap-4">
      <ModuleBar modules={props.modules} />
      <Show
        when={groups().length > 0}
        fallback={
          <p data-module-empty class="py-6 text-center text-sm text-ink-muted">
            {props.modules.prefs.state === 'on'
              ? t('demoOverview.modulesNoneOn')
              : t('demoOverview.modulesNoneOff')}
          </p>
        }
      >
        <For each={groups()}>
          {(entry) => (
            <div
              role="group"
              aria-labelledby={`demo-modules-${entry.group}`}
              data-module-group={entry.group}
              class="flex flex-col gap-2"
            >
              <div
                id={`demo-modules-${entry.group}`}
                class="text-[11px] font-medium uppercase tracking-wide text-ink-extra-muted"
              >
                {t(DEMO_PART_GROUP_LABELS[entry.group])}
              </div>
              <Show
                when={props.modules.prefs.view === 'list'}
                fallback={
                  <div
                    data-module-grid
                    class="grid gap-4"
                    style={{ 'grid-template-columns': props.layout.columns }}
                  >
                    <For each={entry.cards}>
                      {(card) => (
                        <ModuleCardView
                          card={card}
                          manifest={props.manifest}
                          compact={props.compact}
                          layout={props.layout}
                          on={on(card)}
                          previewing={preview() !== undefined}
                          onPreview={openPreview}
                        />
                      )}
                    </For>
                  </div>
                }
              >
                <Card
                  variant="raised"
                  data-module-list
                  class="divide-y divide-edge-divider"
                >
                  <For each={entry.cards}>
                    {(card) => (
                      <ModuleRow
                        card={card}
                        manifest={props.manifest}
                        compact={props.compact}
                        on={on(card)}
                        previewing={preview() !== undefined}
                        onPreview={openPreview}
                      />
                    )}
                  </For>
                </Card>
              </Show>
            </div>
          )}
        </For>
      </Show>
      <PreviewDialog
        card={preview()}
        mode={mode()}
        onMode={setMode}
        manifest={props.manifest}
        compact={props.compact}
        on={on}
        onOpen={(route) => {
          setPreview(undefined);
          props.onOpen(route);
        }}
        onClose={() => setPreview(undefined)}
      />
    </div>
  );
}
