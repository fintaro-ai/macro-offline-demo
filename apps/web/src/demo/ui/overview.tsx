/**
 * The demo overview: what the Demo button opens (`panel.tsx`). Every look,
 * feature, file kind and option of the demo as a card with its screenshot
 * (`gallery/overview-cards.ts`, `gallery/shot.tsx`), grouped in sections,
 * with a search field and a section filter. One click applies or opens what
 * the card shows: a look reloads into its link (with the demo's tools kept),
 * a feature or file opens in Macro, an option runs the shell's own action.
 * The first section, Modules (`module-section.tsx`), switches each part of
 * the app with the same choice as Tailor the demo and previews it live.
 *
 * Wide layouts show the desktop shot above the text; the phone sheet lists
 * one card per row with the phone shot beside the text. The list
 * (`gallery/view-list.tsx`) shows every card as a plain row with a small
 * thumbnail, with the same actions.
 */
import { interfaceLanguage, t } from '@app/lib/i18n';
import { toast } from '@core/component/Toast/Toast';
import { isTouchDevice } from '@core/mobile/isTouchDevice';
import { fireAndForget } from '@core/util/fireAndForget';
import ArrowSquareOutIcon from '@icon/system/regular/arrow-square-out.svg';
import { Telemetry } from '@macro-inc/observability';
import { useNavigate } from '@solidjs/router';
import { Badge, Button, buttonClasses, Card, ConfirmDialog, cn } from '@ui';
import {
  createMemo,
  createSignal,
  For,
  onCleanup,
  onMount,
  Show,
} from 'solid-js';
import { createStore } from 'solid-js/store';
import { useOfferedLiveAgent } from '../agent/ui/context';
import {
  demoDesktopTabsRequested,
  setDemoDesktopTabs,
} from '../desktop-tabs/state';
import {
  GALLERY_BRAND_IDS,
  type GalleryCard,
  galleryBase,
  galleryLink,
} from '../gallery/cards';
import {
  EMPTY_MANIFEST,
  type GalleryManifest,
  type GalleryShotDevice,
  shotFor,
} from '../gallery/manifest';
import { agentCallRoute, favoriteRoute } from '../gallery/open-target';
import {
  cardOffered,
  filterOverview,
  isHostedPage,
  OVERVIEW_CARDS,
  OVERVIEW_SECTION_LABELS,
  OVERVIEW_SECTIONS,
  type OverviewCard,
  type OverviewCommand,
  type OverviewEnv,
  type OverviewFilter,
  pageHref,
} from '../gallery/overview-cards';
import { DEMO_GALLERY_PARAM } from '../gallery/request';
import { createScrollSpy } from '../gallery/scroll-spy';
import { loadManifest, Shot } from '../gallery/shot';
import { ViewGrid, ViewListRow } from '../gallery/view-list';
import { ViewSection } from '../gallery/view-section';
import {
  defaultViewPrefs,
  joinTitle,
  OVERVIEW_VIEW_KEY,
  presentSections,
  readViewPrefs,
  type ThumbLayout,
  thumbLayout,
  toggleCollapsed,
  type ViewSize,
  writeViewPrefs,
} from '../gallery/view-state';
import { ViewToolbar, viewButtonSize } from '../gallery/view-toolbar';
import {
  liveTogetherAvailable,
  requestLiveTogether,
} from '../live-together/request';
import { meetingAiName } from '../meeting-live/ai-name';
import { MeetingEntry } from '../meeting-live/entry';
import { demoKitOffered, demoShows } from '../settings/access';
import { getDemoStore } from '../store/current';
import { type BrandStudio, useBrandStudio } from '../studio/engine';
import { requestedUiKit } from '../variants/ui-request';
import {
  demoWorkspaceThemeRequested,
  setDemoWorkspaceTheme,
} from '../workspace-theme/state';
import { resetDemoData, restartOnboarding, showSignIn } from './actions';
import { useDemoShell } from './context';
import {
  type DockRestore,
  type LookApply,
  lookApplyMode,
  lookIsActive,
  setDockHandoff,
  writeDockRestore,
} from './dock';
import { applyLookLive, readLookState, worldOfBrand } from './dock-look';
import { demoToolsUrl } from './launcher';
import { playLiveSequence } from './live-events';
import { createModules, ModuleSection } from './module-section';

/** The words a card is found by, in the interface language. */
function searchText(card: OverviewCard): string {
  return [card.title, card.hint, card.subtitle, card.theme]
    .filter((key) => key !== undefined)
    .map((key) => t(key))
    .join(' ');
}

function cardTitle(card: OverviewCard): string {
  return joinTitle(t(card.title), card.subtitle && t(card.subtitle));
}

/** The button's words: a look is applied, the rest opened or started. */
function actionLabel(card: OverviewCard): string {
  if (card.action.kind === 'look') return t('demoOverview.apply');
  // A switch says what the click does to it.
  if (
    card.action.kind === 'command' &&
    card.action.command === 'desktop-tabs'
  ) {
    return t(
      demoDesktopTabsRequested()
        ? 'demoDesktopTabs.switchOff'
        : 'demoDesktopTabs.switchOn'
    );
  }
  if (
    card.action.kind === 'command' &&
    card.action.command === 'workspace-theme'
  ) {
    return t(
      demoWorkspaceThemeRequested()
        ? 'demoWorkspaceTheme.switchOff'
        : 'demoWorkspaceTheme.switchOn'
    );
  }
  if (card.action.kind === 'command') return t('demoOverview.start');
  return t('demoOverview.open');
}

/** The demo page with `?demo-gallery`, which opens the gallery page. */
function galleryPageUrl(href: string): string {
  const url = new URL(galleryBase(href));
  url.search = `?${DEMO_GALLERY_PARAM}`;
  return url.href;
}

/** A look's link from this page, keeping the demo's tools on. */
function lookUrl(card: OverviewCard): string | undefined {
  if (card.action.kind !== 'look') return undefined;
  const link = galleryLink(
    location.href,
    card.action.card,
    interfaceLanguage()
  );
  return demoToolsUrl(link, navigator.webdriver === true);
}

type OverviewEntryProps = {
  card: OverviewCard;
  manifest: GalleryManifest;
  compact: boolean;
  layout: ThumbLayout;
  /** Opens the card and docks the window beside the app; none when it can't. */
  onBeside?: (card: OverviewCard) => void;
  /** The look this card applies is the one on screen. */
  active?: boolean;
  /** The card's look is being applied to the preview. */
  applying?: boolean;
  onRun: (card: OverviewCard) => void;
};

/** What specs and the dock find a card or a list row by. */
function entryAttrs(
  props: OverviewEntryProps
): Record<string, string | undefined> {
  return {
    'data-overview-card': props.card.id,
    'data-overview-section': props.card.section,
    'data-overview-active': props.active ? '' : undefined,
  };
}

/** A card's screenshot: the wanted device's, else the other's in its frame. */
function OverviewShot(props: {
  card: OverviewCard;
  manifest: GalleryManifest;
  device: GalleryShotDevice;
  /** Where the shot sits, for the device it shows. */
  class: (shown: GalleryShotDevice) => string | undefined;
  thumbnail?: boolean;
}) {
  const other = (): GalleryShotDevice =>
    props.device === 'desktop' ? 'phone' : 'desktop';
  const shot = () =>
    shotFor(props.manifest, props.card.id, props.device, interfaceLanguage()) ??
    shotFor(props.manifest, props.card.id, other(), interfaceLanguage());
  const shown = () => shot()?.device ?? props.device;
  return (
    <Shot
      shot={shot()}
      device={shown()}
      thumbnail={props.thumbnail}
      class={props.class(shown())}
      alt={t('demoGallery.shotAlt', {
        title: cardTitle(props.card),
        device:
          shown() === 'desktop'
            ? t('demoGallery.deviceDesktop')
            : t('demoGallery.devicePhone'),
      })}
    />
  );
}

/** The marks after a card's title: on screen, new. */
function OverviewBadges(props: { card: OverviewCard; active?: boolean }) {
  return (
    <>
      <Show when={props.active}>
        <Badge
          variant="accent"
          size="xs"
          class="ml-2 align-middle"
          data-overview-active-badge=""
        >
          {t('demoOverview.activeBadge')}
        </Badge>
      </Show>
      <Show when={props.card.isNew}>
        <Badge
          variant="accent"
          size="xs"
          class="ml-2 align-middle"
          data-overview-new=""
        >
          {t('demoOverview.newBadge')}
        </Badge>
      </Show>
    </>
  );
}

/** A card's actions: a new tab for a look, Beside, then the main action. */
function OverviewActions(props: OverviewEntryProps) {
  const newTab = () => lookUrl(props.card);
  return (
    <>
      <Show when={newTab()}>
        {(href) => (
          <a
            href={href()}
            target="_blank"
            rel="noopener"
            aria-label={t('demoOverview.newTabLabel', {
              title: cardTitle(props.card),
            })}
            data-overview-newtab
            class={buttonClasses({
              variant: 'ghost',
              size: isTouchDevice() ? 'sheet' : 'icon-sm',
            })}
          >
            <ArrowSquareOutIcon class="size-3.5" />
          </a>
        )}
      </Show>
      <Show
        when={!props.layout.terse && props.onBeside && besideCard(props.card)}
      >
        <Button
          variant="ghost"
          size={viewButtonSize()}
          data-overview-beside
          aria-label={t('demoOverview.openBesideLabel', {
            title: cardTitle(props.card),
          })}
          onClick={() => props.onBeside?.(props.card)}
        >
          {t('demoOverview.openBeside')}
        </Button>
      </Show>
      <Button
        variant="accent"
        size={viewButtonSize()}
        data-overview-action
        disabled={props.active || props.applying}
        onClick={() => props.onRun(props.card)}
      >
        {props.applying ? t('demoOverview.applying') : actionLabel(props.card)}
      </Button>
    </>
  );
}

function OverviewCardView(props: OverviewEntryProps) {
  return (
    <Card
      variant="raised"
      {...entryAttrs(props)}
      aria-current={props.active ? 'true' : undefined}
      class={cn(
        props.layout.row && 'flex-row items-stretch',
        props.active && 'ring-2 ring-brand-accent'
      )}
    >
      <Card.Media
        class={cn(props.layout.row ? 'w-24 shrink-0 p-2 pr-0' : 'p-3 pb-0')}
      >
        <OverviewShot
          card={props.card}
          manifest={props.manifest}
          device={props.compact ? 'phone' : 'desktop'}
          class={(shown) =>
            cn(
              props.layout.row && shown === 'desktop' && 'mt-2',
              !props.layout.row && shown === 'phone' && 'mx-auto w-3/5'
            )
          }
        />
      </Card.Media>
      <div class="flex min-w-0 flex-1 flex-col">
        <Card.Header>
          <Card.Title>
            {cardTitle(props.card)}
            <OverviewBadges card={props.card} active={props.active} />
          </Card.Title>
          <Card.Description class={cn(props.layout.terse && 'sr-only')}>
            {t(props.card.hint)}
          </Card.Description>
          <Show when={props.card.theme}>
            {(theme) => (
              <div class="flex flex-wrap gap-1 pt-1">
                <Badge variant="secondary" size="xs">
                  {t(theme())}
                </Badge>
              </div>
            )}
          </Show>
        </Card.Header>
        <Card.Footer class="mt-auto flex-wrap justify-end">
          <OverviewActions {...props} />
        </Card.Footer>
      </div>
    </Card>
  );
}

/**
 * A card as a row of the list: the desktop shot as a small thumbnail (a
 * landscape picture suits a row on every device), the title and its marks,
 * the hint on one line, and the card's actions.
 */
function OverviewListRow(props: OverviewEntryProps) {
  return (
    <ViewListRow
      attrs={entryAttrs(props)}
      current={props.active}
      thumbnail={
        <OverviewShot
          card={props.card}
          manifest={props.manifest}
          device="desktop"
          thumbnail
          class={(shown) =>
            cn('shrink-0 rounded-md', shown === 'desktop' ? 'w-20' : 'w-6')
          }
        />
      }
      title={
        <>
          {cardTitle(props.card)}
          <OverviewBadges card={props.card} active={props.active} />
          <Show when={props.card.theme}>
            {(theme) => (
              <Badge variant="secondary" size="xs" class="ml-2 align-middle">
                {t(theme())}
              </Badge>
            )}
          </Show>
        </>
      }
      hint={t(props.card.hint)}
      actions={<OverviewActions {...props} />}
    />
  );
}

/** The booking simulator loads three whole apps: not a card to dock beside. */
const BESIDE_EXCLUDED_ROUTES: readonly string[] = ['/booking-simulator'];

/**
 * Whether a card opens something the window can dock beside. A look applies
 * to the live preview, over a kit or not; a route or file would leave a UI
 * kit, which draws its own frame, and the booking simulator is too heavy.
 */
function besideCard(card: OverviewCard): boolean {
  if (card.action.kind === 'look') return true;
  if (requestedUiKit() !== undefined) return false;
  if (card.action.kind === 'file') return true;
  return (
    card.action.kind === 'route' &&
    !BESIDE_EXCLUDED_ROUTES.includes(card.action.route)
  );
}

export type OverviewProps = {
  /** One card per row with the phone shot (the phone sheet). */
  compact: boolean;
  /** Closes the surface the overview sits in. */
  onClose: () => void;
  /** Switches the surface to its Options tab. */
  onOptions: () => void;
  /** What the surface before this one left: scroll position, applied card. */
  restore?: DockRestore;
};

/** The manifest of the gallery's screenshots, read once per overview. */
function createManifest() {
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
    fireAndForget(read(), 'demo-overview-manifest');
  });
  return manifest;
}

/** The studio, or none where the overview is mounted without one. */
function tryBrandStudio(): BrandStudio | undefined {
  try {
    return useBrandStudio();
  } catch {
    return undefined;
  }
}

/** The scrolling ancestor of an element: the surface's body. */
function scrollerOf(element: HTMLElement | undefined): HTMLElement | undefined {
  for (let each = element?.parentElement; each; each = each.parentElement) {
    if (each.scrollHeight > each.clientHeight) return each;
  }
  return undefined;
}

/** How long the preview waits behind its shimmer before the page reloads. */
const APPLY_PAINT_MS = 60;

export function DemoOverview(props: OverviewProps) {
  const shell = useDemoShell();
  const studio = tryBrandStudio();
  // The look the preview shows, so its card is marked and a click on it does
  // nothing; the brand and the colour mode follow a live switch.
  const look = createMemo(() => readLookState(studio?.activeKit().id));
  const lookActive = (card: OverviewCard) =>
    card.action.kind === 'look' && lookIsActive(card.action.card, look());
  const [applying, setApplying] = createSignal<string>();
  const agent = useOfferedLiveAgent();
  const navigate = useNavigate();
  const manifest = createManifest();
  const [filter, setFilter] = createStore<OverviewFilter>({
    section: 'all',
    query: '',
  });
  // What the viewer keeps between openings: the card size and folded sections.
  const [prefs, setPrefs] = createStore(readViewPrefs(OVERVIEW_VIEW_KEY));
  const savePrefs = () =>
    writeViewPrefs(OVERVIEW_VIEW_KEY, {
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

  // The reset asks here, over the overview: Cancel leaves it open (the
  // shell's own confirmation closes the panel first).
  const [confirmingReset, setConfirmingReset] = createSignal(false);

  const env = (): OverviewEnv => ({
    agent: agent !== undefined && demoShows('demo-agent'),
    hosted: isHostedPage(location.href),
    live: liveTogetherAvailable(),
    part: demoShows,
  });
  const brandOffered = ({ action }: OverviewCard) =>
    action.kind !== 'look' ||
    demoKitOffered(GALLERY_BRAND_IDS[action.card.brand]);
  const offered = createMemo(() =>
    OVERVIEW_CARDS.filter(
      (card) => brandOffered(card) && cardOffered(card, env())
    )
  );
  const cards = createMemo(() => filterOverview(offered(), filter, searchText));
  // Every switchable module, found by the same search (`module-section.tsx`).
  const modules = createModules(() => filter.query);
  const showMeeting = () =>
    `meeting live ${meetingAiName()} astra voice audio`
      .toLowerCase()
      .includes(filter.query.trim().toLowerCase());
  const layout = () => thumbLayout(prefs.size, props.compact);
  const sections = createMemo(() =>
    presentSections(OVERVIEW_SECTIONS, [
      ...cards().map((card) => card.section),
      ...(modules.matching().length > 0 ? (['modules'] as const) : []),
    ])
  );
  // A search shows its matches in every section, folded or not.
  const folded = (section: string) =>
    filter.query.trim() === '' && prefs.collapsed.includes(section);
  const cardsOf = (section: string) =>
    cards().filter((card) => card.section === section);
  /** A section's count: its cards, or the modules the section shows. */
  const countOf = (section: string) =>
    section === 'modules' ? modules.visible().length : cardsOf(section).length;

  let bar: HTMLElement | undefined;
  let root: HTMLElement | undefined;
  const spy = createScrollSpy({
    bar: () => bar,
    sections,
    element: (id) =>
      root?.querySelector<HTMLElement>(`[data-view-section="${id}"]`),
  });
  const chips = () =>
    sections().map((section) => ({
      id: section,
      label: t(OVERVIEW_SECTION_LABELS[section].title),
      count: countOf(section),
    }));
  const allCollapsed = () =>
    sections().length > 0 && sections().every((section) => folded(section));
  const toggleAll = () => {
    setPrefs('collapsed', allCollapsed() ? [] : [...sections()]);
    savePrefs();
  };
  /** Back to the default view: size, search, folds and the top of the page. */
  const resetView = () => {
    const fresh = defaultViewPrefs();
    setFilter({ section: 'all', query: '' });
    setPrefs({ size: fresh.size, collapsed: fresh.collapsed });
    modules.reset();
    savePrefs();
    spy.reset();
    // The nearest scrolling ancestor is the surface's body.
    const scroller = scrollerOf(bar);
    if (scroller) scroller.scrollTop = 0;
  };

  // After a dock move or a soft reload the list opens where it was left.
  onMount(() => {
    const restore = props.restore;
    if (!restore || restore.scroll <= 0) return;
    let tries = 0;
    const apply = () => {
      const scroller = scrollerOf(bar);
      if (scroller) scroller.scrollTop = restore.scroll;
      // The cards render over a few frames: look again until it holds.
      if (
        (!scroller || scroller.scrollTop < restore.scroll - 1) &&
        tries < 20
      ) {
        tries += 1;
        timer = setTimeout(apply, 50);
      }
    };
    let timer = setTimeout(apply, 0);
    onCleanup(() => clearTimeout(timer));
  });

  onMount(() => {
    const span = Telemetry.span('demo.overview_open');
    span.setAttr('overview.cards', offered().length);
    span.setAttr('overview.compact', props.compact);
    span.end();
  });

  const go = (route: string, beside = false) => {
    if (beside) shell.dockPanel();
    // Docked, the window stays beside the screen it opens.
    else if (!shell.panelDocked()) props.onClose();
    navigate(route);
  };

  const command = (name: OverviewCommand) => {
    if (name === 'options') {
      props.onOptions();
      return;
    }
    if (name === 'gallery') {
      window.open(galleryPageUrl(location.href), '_blank', 'noopener');
      return;
    }
    if (name === 'desktop-tabs') {
      // No Cmd/Ctrl-click and no title area to put a strip in on touch.
      if (isTouchDevice()) {
        toast.failure(t('demoDesktopTabs.touchToast'));
        return;
      }
      // The overview is not the settings: the controls stay closed.
      setDemoDesktopTabs(!demoDesktopTabsRequested(), false);
      return;
    }
    if (name === 'workspace-theme') {
      // The overview is not the settings: the controls stay closed.
      setDemoWorkspaceTheme(!demoWorkspaceThemeRequested(), false);
      return;
    }
    if (name === 'guide') return shell.openGuide();
    if (name === 'restart') return shell.openStart();
    if (name === 'reset') {
      setConfirmingReset(true);
      return;
    }
    if (name === 'about') return shell.openAbout();
    if (name === 'flags') return shell.openAbout('flags');
    if (name === 'onboarding') {
      return shell.run(async () => {
        await restartOnboarding();
        return true;
      });
    }
    if (name === 'sign-out') {
      return shell.run(async () => {
        await showSignIn();
        return true;
      });
    }
    props.onClose();
    if (name === 'live-together') {
      requestLiveTogether();
      return;
    }
    if (name === 'live-events') {
      playLiveSequence((route) => navigate(route));
      return;
    }
    if (!agent) return;
    if (name === 'agent-panel') {
      agent.openPanel();
      return;
    }
    if (name === 'agent-tour') {
      fireAndForget(agent.runTour(), 'demo-overview-tour');
      return;
    }
    const route = agentCallRoute(getDemoStore());
    if (route) navigate(route);
    else agent.openPanel();
  };

  /**
   * Applies a look. In the dock the preview beside it changes: brand and
   * colour mode in place, anything else by a soft reload that keeps the dock
   * (`dock.ts`) behind a shimmer. Without the dock the page reloads as ever.
   */
  const applyLook = (
    card: OverviewCard,
    target: GalleryCard,
    mode: LookApply,
    beside: boolean
  ) => {
    const docked = beside || shell.panelDocked();
    if (beside) {
      setDockHandoff({
        at: Date.now(),
        tab: 'overview',
        scroll: scrollerOf(bar)?.scrollTop ?? 0,
      });
      shell.dockPanel();
    }
    if (mode === 'active') return;
    if (docked && mode === 'live' && studio) {
      applyLookLive(target, studio);
      return;
    }
    const url = lookUrl(card);
    if (!url) return;
    if (!docked) {
      location.assign(url);
      return;
    }
    writeDockRestore({
      at: Date.now(),
      tab: 'overview',
      scroll: scrollerOf(bar)?.scrollTop ?? 0,
    });
    setApplying(card.id);
    document.documentElement.setAttribute('data-demo-dock-applying', '');
    // One paint of the shimmer, then the page goes.
    setTimeout(() => location.assign(url), APPLY_PAINT_MS);
  };

  const run = (card: OverviewCard, beside = false) => {
    const span = Telemetry.span('demo.overview_card');
    span.setAttr('overview.card', card.id);
    span.setAttr('overview.section', card.section);
    span.setAttr('overview.action', card.action.kind);
    const action = card.action;
    if (action.kind === 'look') {
      const mode = lookApplyMode(action.card, look(), worldOfBrand);
      span.setAttr('overview.look_mode', mode);
      span.end();
      applyLook(card, action.card, mode, beside);
      return;
    }
    if (action.kind === 'page') {
      span.end();
      window.open(
        pageHref(galleryBase(location.href), action.path),
        '_blank',
        'noopener'
      );
      return;
    }
    if (action.kind === 'route') {
      span.end();
      go(action.route, beside);
      return;
    }
    if (action.kind === 'file') {
      const route = favoriteRoute(getDemoStore(), action.file);
      span.setAttr('overview.found', route !== undefined);
      span.end();
      if (route) go(route, beside);
      else toast.failure(t('demoOverview.fileMissing'));
      return;
    }
    span.end();
    command(action.command);
  };

  return (
    <div
      data-demo-overview
      ref={(element) => {
        root = element;
      }}
      class="flex flex-col gap-5"
    >
      <span class="sr-only" role="status">
        {applying() ? t('demoOverview.applying') : ''}
      </span>
      <ViewToolbar
        view="overview"
        class={
          props.compact
            ? '-top-4 -mx-5 px-5 pt-1'
            : '-top-4 -mx-5 -mt-4 px-5 pt-4'
        }
        ref={(element) => {
          bar = element;
        }}
        compact={props.compact}
        query={filter.query}
        onQuery={(query) => setFilter('query', query)}
        searchLabel={t('demoOverview.search')}
        size={prefs.size}
        onSize={setSize}
        countText={t('demoOverview.count', {
          count:
            cards().length + modules.visible().length + Number(showMeeting()),
        })}
        chips={chips()}
        active={spy.active()}
        onJump={spy.jump}
        onResetView={resetView}
        onResetDemo={() => setConfirmingReset(true)}
        allCollapsed={allCollapsed()}
        onToggleAll={toggleAll}
      />
      <Show when={showMeeting()}>
        <MeetingEntry />
      </Show>
      <Show
        when={
          cards().length > 0 || modules.matching().length > 0 || showMeeting()
        }
        fallback={
          <p class="py-12 text-center text-sm text-ink-muted">
            {t('demoOverview.empty')}
          </p>
        }
      >
        <For each={OVERVIEW_SECTIONS}>
          {(section) => {
            if (section === 'modules') {
              return (
                <Show when={modules.matching().length > 0}>
                  <ViewSection
                    id={section}
                    headingId={`demo-overview-${section}`}
                    attrs={{ 'data-overview-group': section }}
                    title={t(OVERVIEW_SECTION_LABELS[section].title)}
                    hint={t(OVERVIEW_SECTION_LABELS[section].hint)}
                    count={modules.visible().length}
                    collapsed={folded(section)}
                    active={spy.active() === section}
                    onToggle={() => toggleSection(section)}
                  >
                    <ModuleSection
                      modules={modules}
                      manifest={manifest()}
                      compact={props.compact}
                      layout={layout()}
                      onOpen={(route) => go(route)}
                    />
                  </ViewSection>
                </Show>
              );
            }
            const list = createMemo(() => cardsOf(section));
            return (
              <Show when={list().length > 0}>
                <ViewSection
                  id={section}
                  headingId={`demo-overview-${section}`}
                  attrs={{ 'data-overview-group': section }}
                  title={t(OVERVIEW_SECTION_LABELS[section].title)}
                  hint={t(OVERVIEW_SECTION_LABELS[section].hint)}
                  count={list().length}
                  collapsed={folded(section)}
                  active={spy.active() === section}
                  onToggle={() => toggleSection(section)}
                >
                  <ViewGrid
                    layout={layout()}
                    attrs={{ 'data-overview-grid': '' }}
                  >
                    <For each={list()}>
                      {(card) => {
                        const entry = (): OverviewEntryProps => ({
                          card,
                          manifest: manifest(),
                          compact: props.compact,
                          layout: layout(),
                          active: lookActive(card),
                          applying: applying() === card.id,
                          onBeside: !shell.panelDocked()
                            ? (each) => run(each, true)
                            : undefined,
                          onRun: run,
                        });
                        return (
                          <Show
                            when={layout().list}
                            fallback={<OverviewCardView {...entry()} />}
                          >
                            <OverviewListRow {...entry()} />
                          </Show>
                        );
                      }}
                    </For>
                  </ViewGrid>
                </ViewSection>
              </Show>
            );
          }}
        </For>
      </Show>
      <ConfirmDialog
        open={confirmingReset()}
        onOpenChange={setConfirmingReset}
        title={t('demo.resetConfirmTitle')}
        body={t('demo.resetConfirmBody')}
        confirmLabel={t('demo.resetConfirm')}
        cancelLabel={t('demo.cancel')}
        tone="danger"
        pending={shell.busy()}
        onConfirm={() =>
          shell.run(async () => {
            await resetDemoData();
            return true;
          })
        }
      />
    </div>
  );
}
