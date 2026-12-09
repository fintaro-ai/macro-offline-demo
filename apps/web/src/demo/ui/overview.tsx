/**
 * The demo overview: what the Demo button opens (`panel.tsx`). Every look,
 * feature, file kind and option of the demo as a card with its screenshot
 * (`gallery/overview-cards.ts`, `gallery/shot.tsx`), grouped in sections,
 * with a search field and a section filter. One click applies or opens what
 * the card shows: a look reloads into its link (with the demo's tools kept),
 * a feature or file opens in Macro, an option runs the shell's own action.
 *
 * Wide layouts show the desktop shot above the text; the phone sheet lists
 * one card per row with the phone shot beside the text.
 */
import { interfaceLanguage, t } from '@app/lib/i18n';
import { toast } from '@core/component/Toast/Toast';
import { isTouchDevice } from '@core/mobile/isTouchDevice';
import { fireAndForget } from '@core/util/fireAndForget';
import ArrowSquareOutIcon from '@icon/system/regular/arrow-square-out.svg';
import MagnifyingGlassIcon from '@icon/system/regular/magnifying-glass.svg';
import { Telemetry } from '@macro-inc/observability';
import { useNavigate } from '@solidjs/router';
import {
  Badge,
  Button,
  buttonClasses,
  Card,
  cn,
  Input,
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
import { useOfferedLiveAgent } from '../agent/ui/context';
import {
  demoDesktopTabsRequested,
  setDemoDesktopTabs,
} from '../desktop-tabs/state';
import { galleryBase, galleryLink } from '../gallery/cards';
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
  type OverviewSection,
  pageHref,
} from '../gallery/overview-cards';
import { DEMO_GALLERY_PARAM } from '../gallery/request';
import { loadManifest, Shot } from '../gallery/shot';
import { demoShows } from '../settings/access';
import { getDemoStore } from '../store/current';
import {
  demoWorkspaceThemeRequested,
  setDemoWorkspaceTheme,
} from '../workspace-theme/state';
import { restartOnboarding, showSignIn } from './actions';
import { useDemoShell } from './context';
import { demoToolsUrl } from './launcher';
import { playLiveSequence } from './live-events';

/** The words a card is found by, in the interface language. */
function searchText(card: OverviewCard): string {
  return [card.title, card.hint, card.subtitle, card.theme]
    .filter((key) => key !== undefined)
    .map((key) => t(key))
    .join(' ');
}

function cardTitle(card: OverviewCard): string {
  return card.subtitle
    ? `${t(card.title)} · ${t(card.subtitle)}`
    : t(card.title);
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

function OverviewCardView(props: {
  card: OverviewCard;
  manifest: GalleryManifest;
  compact: boolean;
  /** Opens the card and docks the window on the right; none when it can't. */
  onBeside?: (card: OverviewCard) => void;
  onRun: (card: OverviewCard) => void;
}) {
  const device = (): GalleryShotDevice => (props.compact ? 'phone' : 'desktop');
  const other = (): GalleryShotDevice => (props.compact ? 'desktop' : 'phone');
  // The layout's own shot, else the other device's in its frame.
  const shot = () =>
    shotFor(props.manifest, props.card.id, device(), interfaceLanguage()) ??
    shotFor(props.manifest, props.card.id, other(), interfaceLanguage());
  const shownDevice = () => shot()?.device ?? device();
  const newTab = () => lookUrl(props.card);
  return (
    <Card
      variant="raised"
      data-overview-card={props.card.id}
      data-overview-section={props.card.section}
      class={cn(props.compact && 'flex-row items-stretch')}
    >
      <Card.Media
        class={cn(props.compact ? 'w-24 shrink-0 p-2 pr-0' : 'p-3 pb-0')}
      >
        <Shot
          shot={shot()}
          device={shownDevice()}
          class={cn(props.compact && shownDevice() === 'desktop' && 'mt-2')}
          alt={t('demoGallery.shotAlt', {
            title: cardTitle(props.card),
            device:
              shownDevice() === 'desktop'
                ? t('demoGallery.deviceDesktop')
                : t('demoGallery.devicePhone'),
          })}
        />
      </Card.Media>
      <div class="flex min-w-0 flex-1 flex-col">
        <Card.Header>
          <Card.Title>
            {cardTitle(props.card)}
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
          </Card.Title>
          <Card.Description>{t(props.card.hint)}</Card.Description>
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
        <Card.Footer class="mt-auto justify-end">
          <Show when={newTab()}>
            {(href) => (
              <a
                href={href()}
                target="_blank"
                rel="noopener"
                aria-label={t('demoOverview.newTabLabel', {
                  title: cardTitle(props.card),
                })}
                class={buttonClasses({ variant: 'ghost', size: 'icon-sm' })}
              >
                <ArrowSquareOutIcon class="size-3.5" />
              </a>
            )}
          </Show>
          <Show when={props.onBeside && besideCard(props.card)}>
            <Button
              variant="ghost"
              size="sm"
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
            variant="secondary"
            size="sm"
            data-overview-action
            onClick={() => props.onRun(props.card)}
          >
            {actionLabel(props.card)}
          </Button>
        </Card.Footer>
      </div>
    </Card>
  );
}

/** Whether a card opens a screen the window can dock beside. */
function besideCard(card: OverviewCard): boolean {
  return card.action.kind === 'route' || card.action.kind === 'file';
}

export type OverviewProps = {
  /** One card per row with the phone shot (the phone sheet). */
  compact: boolean;
  /** Closes the surface the overview sits in. */
  onClose: () => void;
  /** Switches the surface to its Options tab. */
  onOptions: () => void;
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

export function DemoOverview(props: OverviewProps) {
  const shell = useDemoShell();
  const agent = useOfferedLiveAgent();
  const navigate = useNavigate();
  const manifest = createManifest();
  const [filter, setFilter] = createStore<OverviewFilter>({
    section: 'all',
    query: '',
  });

  const env = (): OverviewEnv => ({
    agent: agent !== undefined && demoShows('demo-agent'),
    hosted: isHostedPage(location.href),
    part: demoShows,
  });
  const offered = createMemo(() =>
    OVERVIEW_CARDS.filter((card) => cardOffered(card, env()))
  );
  const cards = createMemo(() => filterOverview(offered(), filter, searchText));

  onMount(() => {
    const span = Telemetry.span('demo.overview_open');
    span.setAttr('overview.cards', offered().length);
    span.setAttr('overview.compact', props.compact);
    span.end();
  });

  const sectionOptions = (): TabOption<OverviewSection | 'all'>[] => [
    { value: 'all', label: t('demoOverview.filterAll') },
    ...OVERVIEW_SECTIONS.filter((section) =>
      offered().some((card) => card.section === section)
    ).map((section) => ({
      value: section,
      label: t(OVERVIEW_SECTION_LABELS[section].title),
    })),
  ];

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
    if (name === 'reset') return shell.confirmReset();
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

  const run = (card: OverviewCard, beside = false) => {
    const span = Telemetry.span('demo.overview_card');
    span.setAttr('overview.card', card.id);
    span.setAttr('overview.section', card.section);
    span.setAttr('overview.action', card.action.kind);
    const action = card.action;
    if (action.kind === 'look') {
      const url = lookUrl(card);
      span.end();
      if (url) location.assign(url);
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
    <div data-demo-overview class="flex flex-col gap-5">
      <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div class="relative w-full sm:w-64">
          <MagnifyingGlassIcon class="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted" />
          <Input
            type="search"
            class="w-full pl-8"
            value={filter.query}
            placeholder={t('demoOverview.search')}
            aria-label={t('demoOverview.search')}
            onInput={(event) => setFilter('query', event.currentTarget.value)}
          />
        </div>
        <Tabs
          aria-label={t('demoOverview.filterSection')}
          options={sectionOptions()}
          value={filter.section}
          onChange={(section) => setFilter('section', section)}
          size="sm"
          wrap
        />
        <span data-overview-count class="text-xs text-ink-subtle">
          {t('demoOverview.count', { count: cards().length })}
        </span>
      </div>
      <Show
        when={cards().length > 0}
        fallback={
          <p class="py-12 text-center text-sm text-ink-muted">
            {t('demoOverview.empty')}
          </p>
        }
      >
        <For each={OVERVIEW_SECTIONS}>
          {(section) => {
            const list = createMemo(() =>
              cards().filter((card) => card.section === section)
            );
            return (
              <Show when={list().length > 0}>
                <section
                  data-overview-group={section}
                  aria-labelledby={`demo-overview-${section}`}
                  class="flex flex-col gap-3"
                >
                  <div class="flex flex-col gap-0.5">
                    <h3
                      id={`demo-overview-${section}`}
                      class="text-base font-semibold leading-6 text-ink"
                    >
                      {t(OVERVIEW_SECTION_LABELS[section].title)}
                    </h3>
                    <p class="text-sm leading-5 text-ink-muted">
                      {t(OVERVIEW_SECTION_LABELS[section].hint)}
                    </p>
                  </div>
                  <div
                    class={cn(
                      'grid gap-4',
                      props.compact
                        ? 'grid-cols-1'
                        : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4'
                    )}
                  >
                    <For each={list()}>
                      {(card) => (
                        <OverviewCardView
                          card={card}
                          manifest={manifest()}
                          compact={props.compact}
                          onBeside={
                            isTouchDevice() || shell.panelDocked()
                              ? undefined
                              : (each) => run(each, true)
                          }
                          onRun={run}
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
  );
}
