/**
 * Warmthunder: Macro's navigation taken over (a UI kit variant, see
 * `../README.md` and `./README.md`), in two layouts of one kit
 * (`../shells.ts`):
 *
 * - **`windows`** (variant `warmthunder`): a desktop. The launcher
 *   (`launcher.tsx`) lists Macro's modules with marks for their windows;
 *   the one live frame covers the desk right of it, loaded with
 *   `?demo-layout=float`, so Macro's own panes are the floating windows
 *   (`../kit/float/`) over the wallpaper the page draws. A click opens a
 *   module's window or brings it forward (again on the one in front, the
 *   module goes home), Shift or a middle click opens another window, Alt+1…9
 *   do the same by number; the window keys (`keys.ts`) and the palette's
 *   window commands drive the frame over `VARIANT_WINDOW`. The span
 *   `warmthunder.window_open` (`../kit/window-open.ts`) runs from the press
 *   to the frame reporting the window in front. Kit views open as windows
 *   inside the floating frame (`#/wt-native/<view>`,
 *   `../kit/native-window.ts`); `desk.tsx` draws only the empty-desktop
 *   card (three starts), the poster, the soft cap's question and the
 *   window strip.
 * - **`tabs`** (variant `warmthunder-tabs`): the launcher lists Macro's
 *   modules as tabs, then the kit's native views over Macro's API. The
 *   stage shows one tab, or two side by side (a live one with a native one,
 *   or two native ones); a module's own navigation stays in its Macro side
 *   panel inside the frame.
 *
 * There is exactly one live frame (`../kit/live-frame.tsx`). It stays in
 * one place in the document for the whole session (moving an iframe loads
 * it again): the stage moves it between its grid areas and hides it, never
 * re-parents it. A tab switch presses the module in the frame
 * (`VARIANT_VIEW`), which takes well under a second; once the frame is
 * ready, every other module's code loads at idle, one at a time. The kit's
 * frame engine (`../kit/frame-engine.ts`) holds presses until the frame is
 * alive and runs the span `warmthunder.tab_switch` from the press to the
 * frame reporting the module (or 5 s, `timeout`).
 *
 * The root is `KitRoot`. Tablets (701-1199 px) show the launcher as icons;
 * its brand lays the full launcher over the stage or desk behind a scrim
 * (on the desk, windows open maximized there and snap only to halves, from
 * 1024 px). Phones (700 px and below) take the tab layout in both variants:
 * a tab bar and a Windows sheet (`tab-bar.tsx`), one pane with no stage bar,
 * and a frame in Macro's phone layout: crossing 700 px loads the frame once
 * more in the other layout, at the route it showed.
 *
 * The shell owns the arrangement only: `state.ts` holds it, `stage.ts`
 * places it, `history.ts` keeps undo (of the arrangement, not of tab
 * switches), `commands.ts` matches the palette.
 */
import { type TranslationKey, t } from '@app/lib/i18n';
import { useOptionalSplitRouter } from '@app/lib/split-router';
import { debounce } from '@core/util/debounce';
import { fireAndForget } from '@core/util/fireAndForget';
import {
  batch,
  createEffect,
  createMemo,
  createSignal,
  For,
  on,
  onCleanup,
  onMount,
  Show,
  untrack,
} from 'solid-js';
import { createStore, produce, reconcile, unwrap } from 'solid-js/store';
import { readFocusMode } from '../../focus/mode';
import { demoRouteShown } from '../../settings/access';
import { getDemoStore } from '../../store/current';
import { themeRequest } from '../../studio/engine/theme-request';
import { requestDemoShell } from '../../ui/visibility';
import { startVariantBridge } from '../frame-env';
import {
  VARIANT_ROUTE,
  VARIANT_VIEW,
  type VariantArrange,
  type VariantCommand,
  type VariantKey,
  type VariantNavItem,
  type VariantNavMessage,
  type VariantRect,
  type VariantSnapKey,
  type VariantWindowInfo,
  type VariantWindowsMessage,
} from '../frame-messages';
import { useKitBrand } from '../kit/brand';
import { createKitBackend } from '../kit/data/kit-backend';
import { demoEntryShown } from '../kit/demo-entry';
import {
  applyLinkLayout,
  capChoice,
  type DeskLayout,
  deskFromReport,
  deskMatches,
  deskRoute,
  linkDesk,
  restoreOp,
  WINDOW_SOFT_CAP,
  windowId,
  withBeside,
  withFront,
} from '../kit/desk-layout';
import { dragPolicy } from '../kit/float/geometry';
import { createFrameEngine } from '../kit/frame-engine';
import {
  appendLog,
  emptyStacks,
  type LogEntry,
  recordChange,
  redoChange,
  undoChange,
} from '../kit/history';
import { altReleased } from '../kit/keys';
import { createSystemDark, KitRoot, type KitShellProps } from '../kit/kit-root';
import { launchAction, recentWindows, windowMarks } from '../kit/launcher';
import { LiveFrame } from '../kit/live-frame';
import { nativeWindowHref } from '../kit/native-window';
import {
  finishProcess,
  NO_PROGRESS,
  PROCESS_PLAY_MS,
  type ProcessMove,
  type ProcessProgress,
  processPlay,
  startStep,
} from '../kit/process';
import {
  createWindowOpenTracker,
  type WindowOpenFrom,
} from '../kit/window-open';
import { createWindowWaiter, windowOf } from '../kit/window-wait';
import { variantRoutePath } from '../registry';
import { takeUiKitTheme } from '../ui-request';
import { AssistantCard, AssistantChip, assistantLabel } from './assistant';
import { brandStyle } from './brand';
import {
  DEFAULT_HIDDEN_TABS,
  isLive,
  MOTIONS,
  NATIVE_TABS,
  nativeTab,
  WALLPAPER_IDS,
  WALLPAPERS,
  type WtSettings,
  type WtWallpaperId,
  windowView,
} from './catalog';
import {
  type WindowCommandLabel,
  type WtCommand,
  windowCommands,
} from './commands';
import type { ConfigViewProps } from './config-view';
import {
  type CycleItem,
  CycleStrip,
  DeskCapPrompt,
  DeskEmpty,
  DeskPoster,
  type DeskStart,
} from './desk';
import { HistoryDialog, PaletteDialog, SettingsDialog } from './dialogs';
import { Icon } from './icons';
import {
  advanceIntroRun,
  canStandBeside,
  deskMatchesLink,
  hashWithLink,
  INTRO_WINDOW_WAIT_MS,
  type IntroRun,
  type IntroStep,
  type IntroView,
  introDelay,
  introFromFocusMode,
  introView,
  introWindow,
  type LinkState,
  linkPairs,
  readIntroLink,
  searchWithoutLink,
  shouldRunIntro,
  startIntroRun,
} from './intro';
import { IntroCard } from './intro-card';
import { shellKeyOf, snapKeyAction, type WtKey } from './keys';
import { Landscape } from './landscape';
import { Launcher, type LaunchPress } from './launcher';
import { NativeView } from './native-views';
import { StageBars } from './pane-frame';
import { shownProcessSteps, type WtProcessStep } from './process';
import {
  COMPACT_MAX_WIDTH,
  canSplit,
  type PaneArea,
  paneDepth,
  pickTab,
  railIsTablet,
  railMode,
  type StageEnv,
  stagePanes,
} from './stage';
import {
  browserStorage,
  defaultState,
  loadDesk,
  loadState,
  saveDesk,
  saveState,
  validSplit,
  type WtLayoutSlot,
  type WtState,
} from './state';
import { MoreSheet, TabBar } from './tab-bar';
import {
  isShown,
  liveTabs,
  orderedTabs,
  phoneTabs,
  stepTab,
  tabAt,
  tabGroups,
  tabMeta,
  tabNumber,
  withoutHidden,
} from './tabs';
import './warmthunder.css';

type Dialog = 'settings' | 'history' | 'palette';

type Toast = { id: number; text: string };

/** The process play-through while it runs. */
type ProcessPlayRun = { moves: ProcessMove<WtProcessStep>[]; index: number };

/** What the page knows of the stage, never saved (the frame's: `frame`). */
type Runtime = {
  /** Focus: the rail steps aside, the stage takes the window. */
  focus: boolean;
  focusedPane: PaneArea;
  width: number;
  /** A tablet's rail is open over the stage. */
  overlay: boolean;
  /** A phone's Windows sheet is open. */
  moreOpen: boolean;
  /** The window desktop: the strip Alt+` steps through while Alt is held. */
  cycle?: WindowCycle;
  /** The window desktop: the window Focus maximized, to restore after. */
  focusPane?: string;
};

/** Alt+` stepping through the windows, most recently used first. */
type WindowCycle = { order: string[]; index: number };

const TOAST_MS = 2600;
/**
 * The page lost focus while cycling (the person switched apps): with no
 * Alt release on its way, the cycle commits after this long.
 */
const CYCLE_BLUR_MS = 900;

/** The frame's module while no live tab is in the arrangement. */
const FALLBACK_LIVE_TAB = 'mail';

/** The desk saves its windows this long after they last changed. */
const DESK_SAVE_MS = 300;

/**
 * How long after the frame's first report the desk waits for its saved
 * windows to come back before it saves what it shows over them.
 */
const DESK_RESTORE_WAIT_MS = 4000;

/** One more window at the soft cap: what the person is asked to close. */
type CapAsk = { pane: string; title: string; open: () => void };

/**
 * The window desktop's windows with the link laid over them: `wt-windows`
 * names them (front first), `wt-layout` lays them out, `wt-tab` brings one
 * to the front and `wt-split` snaps one right of it. Undefined when the
 * link names none of these.
 */
function linkedDesk(
  saved: DeskLayout,
  link: ReturnType<typeof readIntroLink>
): DeskLayout | undefined {
  if (!link.windows && !link.layout && !link.tab && !link.split)
    return undefined;
  // The kit's own address names the saved desk: its free boxes and
  // minimized windows stay, so a reload changes nothing.
  const named =
    link.windows && !deskMatchesLink(saved, link.windows, link.layout);
  let desk =
    named && link.windows ? linkDesk(link.windows, link.layout) : saved;
  if (!link.windows && link.layout) desk = applyLinkLayout(desk, link.layout);
  if (link.tab) desk = withFront(desk, link.tab);
  if (link.split) desk = withBeside(desk, link.split);
  return desk === saved ? undefined : desk;
}

/**
 * A window's route among `tabs`: a kit view's (`/wt-native/<view>`), else
 * its module's. The desk resolves saved windows with it at boot and after
 * every restart, so both start the frame at the same routes.
 */
function windowHrefIn(
  tabs: readonly VariantNavItem[]
): (id: string) => string | undefined {
  return (id) => {
    const view = windowView(id);
    if (view) return nativeWindowHref(view);
    return tabs.find((item) => item.id === id)?.href;
  };
}

/** The link's window ids that can be routed (`?wt-windows=foo` names none). */
function routableLink(
  link: ReturnType<typeof readIntroLink>,
  hrefOf: (id: string) => string | undefined
): ReturnType<typeof readIntroLink> {
  const known = (id: string | undefined) =>
    id !== undefined && hrefOf(id) !== undefined ? id : undefined;
  const windows = link.windows?.filter((id) => hrefOf(id) !== undefined);
  return {
    ...link,
    windows: windows && windows.length > 0 ? windows : undefined,
    tab: known(link.tab),
    split: known(link.split),
  };
}

/** The link's tab and split, laid over the saved arrangement. */
function applyLinkTabs(
  state: WtState,
  link: { tab?: string; split?: string }
): boolean {
  if (!link.tab && !link.split) return false;
  if (link.tab) state.active = link.tab;
  state.split = validSplit(state.active, link.split ?? state.split);
  return true;
}

export function WarmthunderShell(props: KitShellProps) {
  const storage = browserStorage();
  const link = readIntroLink(location.search, location.hash);
  /** Each layout keeps its own arrangement (`state.ts`). */
  const slot: WtLayoutSlot = props.layout === 'windows' ? 'windows' : 'tabs';
  const initial = loadState(storage, slot);
  const stored = JSON.stringify(initial);
  // `wt-reveal`, `wt-focus`, `wt-theme`, `wt-tab` and `wt-split` set the
  // kit's own settings and arrangement, as a link would.
  if (link.reveal !== undefined) initial.settings.introReveal = link.reveal;
  if (link.focusBlur !== undefined) initial.settings.focusBlur = link.focusBlur;
  applyLinkTabs(initial, link);
  // A new kit link's `?demo-theme=` opens the kit in that mode too, once;
  // the kit's own `wt-theme` wins over it.
  const linkedTheme = themeRequest(takeUiKitTheme());
  const openTheme =
    link.theme ??
    (linkedTheme === 'system' ? 'auto' : (linkedTheme ?? undefined));
  if (openTheme) initial.settings.theme = openTheme;
  // Saved only when the link changed something: the kit's own address
  // names what is saved, so a reload writes nothing.
  if (JSON.stringify(initial) !== stored) saveState(storage, initial, slot);
  // The demo-wide focus mode turns the matching options on for this load;
  // a `wt-*` parameter above wins over it.
  const demoFocus = introFromFocusMode(readFocusMode());
  if (link.reveal === undefined && demoFocus.reveal !== undefined)
    initial.settings.introReveal = demoFocus.reveal;
  if (link.focusBlur === undefined && demoFocus.focusBlur !== undefined)
    initial.settings.focusBlur = demoFocus.focusBlur;
  const [state, setState] = createStore<WtState>(initial);

  const [runtime, setRuntime] = createStore<Runtime>({
    focus: false,
    focusedPane: 'a',
    width: typeof window === 'undefined' ? 1440 : window.innerWidth,
    overlay: false,
    moreOpen: false,
  });
  const compact = () => runtime.width <= COMPACT_MAX_WIDTH;
  /** The window desktop: the `windows` layout, on tablets and desktops. */
  const windowsLayout = props.layout === 'windows';
  const desk = () => windowsLayout && !compact();
  const stageEnv = (): StageEnv => ({
    width: runtime.width,
    compact: compact(),
  });

  // --- The live frame -------------------------------------------------------

  // Before the frame reports, the tabs are the demo's order.
  const bootTabs = liveTabs(undefined);
  const bootIds = bootTabs.map((item) => item.id);
  /** The module the frame is started at: its first route. */
  const startTab =
    [initial.active, initial.split].find(
      (id): id is string => !!id && bootIds.includes(id)
    ) ??
    bootIds[0] ??
    FALLBACK_LIVE_TAB;
  /** A window's route before the frame reports: a kit view's or a module's. */
  const bootHref = windowHrefIn(bootTabs);
  // The window desktop starts at its saved windows (or the link's): every
  // window's route at once, their boxes put back once the frame is alive.
  // A link naming no window that can be routed keeps the saved desk.
  const deskBoot = windowsLayout && !untrack(compact);
  const linked = windowsLayout
    ? linkedDesk(loadDesk(storage), routableLink(link, bootHref))
    : undefined;
  if (linked && deskRoute(linked, bootHref)) saveDesk(storage, linked);
  const savedDesk = windowsLayout
    ? linked && deskRoute(linked, bootHref)
      ? linked
      : loadDesk(storage)
    : undefined;
  /** The desk as saved last: what a reload puts back, and the address names. */
  const [deskSaved, setDeskSaved] = createSignal(savedDesk);
  const keepDesk = (next: DeskLayout) => {
    saveDesk(storage, next);
    setDeskSaved(next);
  };

  // --- The address ----------------------------------------------------------

  // The kit's arrangement and settings live in its route's hash query
  // (`#/variants/warmthunder?wt-tab=calendar`, `intro.ts`), so a reload or a
  // copied address opens the kit as it is. Written through the router with
  // replace: the route stays mounted and Back is not filled with arranging.
  const router = useOptionalSplitRouter();
  const routePath = variantRoutePath(props.variant);
  const linkState = (): LinkState => ({
    settings: {
      introReveal: state.settings.introReveal,
      focusBlur: state.settings.focusBlur,
      theme: state.settings.theme,
    },
    tabs: desk() ? undefined : { active: state.active, split: state.split },
    desk: desk() ? deskSaved() : undefined,
  });
  const addressPairs = createMemo(() => linkPairs(linkState()), undefined, {
    equals: (a, b) => JSON.stringify(a) === JSON.stringify(b),
  });
  const writeAddress = (pairs: readonly (readonly [string, string])[]) => {
    // A framed kit (a gallery card) never writes its own or the page's URL.
    if (window.parent !== window) return;
    const hash = location.hash;
    if (hash.replace(/^#/, '').split('?')[0] !== routePath) return;
    // Parameters before the hash were read once; the hash query keeps them.
    const search = searchWithoutLink(location.search);
    if (search !== location.search)
      history.replaceState(
        history.state,
        '',
        `${location.pathname}${search}${hash}`
      );
    const next = hashWithLink(hash, pairs);
    if (next === hash) return;
    if (router)
      fireAndForget(
        router.navigate(next.slice(1), { replace: true }),
        'warmthunder.address'
      );
    else
      history.replaceState(
        history.state,
        '',
        `${location.pathname}${location.search}${next}`
      );
  };
  createEffect(on(addressPairs, writeAddress));
  const deskStart =
    deskBoot && savedDesk ? deskRoute(savedDesk, bootHref) : undefined;
  const frame = createFrameEngine({
    spanPrefix: 'warmthunder',
    startAt: startTab,
    route:
      deskStart ??
      bootTabs.find((item) => item.id === startTab)?.href ??
      `/${startTab}`,
    phone: untrack(compact),
    isLive,
    kindOf: (id) => tabMeta(id).kind,
    liveIds: () => liveIds(),
  });
  // Held until the frame's bridge is alive, then sent after its first nav.
  const deskRestore =
    deskStart && savedDesk ? restoreOp(savedDesk, bootHref) : undefined;
  if (deskRestore) frame.window(deskRestore);

  // --- Tabs -----------------------------------------------------------------

  const live = createMemo(() =>
    withoutHidden(liveTabs(frame.state.nav), state.hiddenTabs)
  );
  // The configurator is a tab of the tabs layout; windows have no state to edit.
  const groups = createMemo(() =>
    tabGroups(live(), state.hiddenTabs, !windowsLayout)
  );
  const liveIds = () => live().map((item) => item.id);
  const hrefOf = (id: string) =>
    live().find((item) => item.id === id)?.href ?? `/${id}`;
  /** A saved window's route now: as `bootHref`, over the frame's modules. */
  const deskHref = (id: string) => windowHrefIn(live())(id);

  const [intro, setIntro] = createSignal<IntroRun | undefined>(
    shouldRunIntro({
      link,
      introSeen: initial.introSeen,
      automated: navigator.webdriver === true,
    })
      ? startIntroRun(
          untrack(liveIds),
          untrack(desk) ? 'windows' : 'tabs',
          dragPolicy(runtime.width)
        )
      : undefined
  );
  /** What the stage shows: the arrangement, or the introduction's view. */
  const view = (): IntroView => {
    const run = intro();
    return run
      ? introView(state, run.steps, run.index, state.settings.introReveal)
      : { active: state.active, split: state.split };
  };
  const introStep = () => {
    const run = intro();
    return run?.steps[run.index];
  };
  const panes = () => stagePanes(view(), stageEnv());
  /** The live tab the stage shows, which the frame must show too. */
  const frameTab = () => {
    const shown = panes();
    if (shown.liveArea === 'a') return shown.primary;
    if (shown.liveArea === 'b') return shown.secondary;
    return undefined;
  };

  const [dialog, setDialog] = createSignal<Dialog>();
  const [toasts, setToasts] = createSignal<Toast[]>([]);
  const [log, setLog] = createSignal<LogEntry[]>([]);
  const [stacks, setStacks] = createSignal(emptyStacks<WtState>());
  const [revision, setRevision] = createSignal(0);
  const systemDark = createSystemDark();
  const [assistantOpen, setAssistantOpen] = createSignal(false);
  /** How far the assistant's process has come (this session only). */
  const [progress, setProgress] = createSignal<ProcessProgress>(NO_PROGRESS);
  /** The process play-through while it runs: its moves and where it is. */
  const [play, setPlay] = createSignal<ProcessPlayRun>();
  /** Any other press takes over from the play-through. */
  const stopPlay = () => {
    if (!play()) return;
    setPlay(undefined);
    waiter.clear();
  };

  const backend = createKitBackend();
  const bumpRevision = () => setRevision((value) => value + 1);

  // --- Toasts and history -------------------------------------------------

  let toastSeq = 0;
  const notify = (text: string) => {
    const id = ++toastSeq;
    setToasts((list) => [...list.slice(-2), { id, text }]);
    setTimeout(
      () => setToasts((list) => list.filter((toast) => toast.id !== id)),
      TOAST_MS
    );
  };

  const snapshot = (): WtState => structuredClone(unwrap(state));
  const persist = () => saveState(storage, snapshot(), slot);
  const logEntry = (title: TranslationKey, detail: string) =>
    setLog(appendLog(log(), { title: t(title), detail, at: new Date() }));

  // --- Frame messages -------------------------------------------------------

  /** A route to open in place of the next press of this tab. */
  let routeNext: { tab: string; path: string } | undefined;

  /** Presses the stage's live tab in the frame, when it shows another. */
  const syncFrame = () => {
    // On the desk the windows are the frame's: the introduction opens
    // windows there itself (`runDeskIntroStep`).
    if (desk()) return;
    const id = frameTab();
    if (!id || id === frame.at()) return;
    const route = routeNext?.tab === id ? routeNext.path : undefined;
    routeNext = undefined;
    frame.show(id, route);
  };
  // The frame is the outside system: whatever changes the stage's live tab
  // (a click, a key, the introduction, undo) presses it there.
  createEffect(on(frameTab, syncFrame));

  // --- Phone windows ---------------------------------------------------------

  /** The modules and kit views opened on the phone, most recent first. */
  const [phoneOpened, setPhoneOpened] = createSignal<string[]>([]);
  /** A tab shown on the phone joins its Windows sheet, in front. */
  const notePhoneWindow = (id: string) => {
    if (!compact()) return;
    setPhoneOpened((list) =>
      [id, ...list.filter((each) => each !== id)].slice(0, WINDOW_SOFT_CAP)
    );
  };
  /** The Windows sheet's cards: the tab showing, then the others opened. */
  const phoneWindows = () => {
    const active = view().active;
    return [active, ...phoneOpened().filter((id) => id !== active)].slice(
      0,
      WINDOW_SOFT_CAP
    );
  };
  /** A card's ×: it leaves the sheet; closing the one showing shows the next. */
  const closePhoneWindow = (id: string) => {
    const next = phoneWindows().find((each) => each !== id);
    // Switch first: leaving a tab notes it, so it is dropped after.
    if (id === view().active && next) openTab(next, { split: false });
    setPhoneOpened((list) => list.filter((each) => each !== id));
  };

  /** The frame moved to another module by itself: the stage follows it. */
  const followFrame = (id: string) => {
    notePhoneWindow(id);
    frame.follow(id);
    const area = panes().liveArea;
    if (area === null) return;
    setState(area === 'a' ? 'active' : 'split', id);
    persist();
  };

  /** Tabs the frame no longer lists (a demo setting hid them) are dropped. */
  const dropUnlisted = (nav: VariantNavMessage) => {
    const ids = nav.items
      .map((item) => item.id)
      .filter((id) => isShown(id, state.hiddenTabs));
    if (ids.length === 0) return;
    const listed = (id: string) =>
      isShown(id, state.hiddenTabs) && (!isLive(id) || ids.includes(id));
    if (!listed(state.active))
      setState({
        active: ids[0] ?? NATIVE_TABS[0]?.id ?? 'board',
        split: null,
      });
    else if (state.split && !listed(state.split)) setState('split', null);
  };

  const onNav = (nav: VariantNavMessage) => {
    frame.nav(nav);
    armDeskSave();
    if (intro()) return;
    dropUnlisted(nav);
    const active = nav.active;
    if (desk()) return;
    if (active && isLive(active) && active !== frame.at() && frame.settled())
      followFrame(active);
  };

  const onFrameReload = () => {
    frame.reload();
    // The reload dropped any restore still held for the first nav, and the
    // frame comes back with its windows placed fresh: send the saved desk
    // again and save nothing over it until it is back.
    if (desk()) {
      writeDesk.clear();
      const saved = loadDesk(storage);
      const op = restoreOp(saved, deskHref);
      if (op) {
        frame.window(op);
        awaitDesk(saved, deskHref);
      }
    }
    syncFrame();
  };

  /**
   * The window crossed the phone width: a new frame loads in the other
   * layout, once per crossing, where the old one was (or was asked) to be.
   */
  const restartFrame = (phone: boolean) => {
    // The introduction belongs to the layout it started in.
    finishIntro();
    const tab = frameTab() ?? frame.at();
    // Leaving the desk: the windows reported last are saved now, before the
    // restart forgets them (the debounced save would find no desk).
    if (windowsLayout && phone) {
      writeDesk.clear();
      const report = frame.state.windows;
      if (report && !intro() && !deskTarget)
        keepDesk(deskFromReport(report.windows));
    }
    // Back at the desk width, the window desktop puts its windows back,
    // with the module the phone showed in front.
    const saved =
      windowsLayout && !phone ? withFront(loadDesk(storage), tab) : undefined;
    const route = saved ? deskRoute(saved, deskHref) : undefined;
    const op = saved ? restoreOp(saved, deskHref) : undefined;
    frame.restart(phone, tab, hrefOf(tab), route);
    if (saved && op) {
      frame.window(op);
      awaitDesk(saved, deskHref);
    }
  };

  // --- Windows (the desk) ---------------------------------------------------

  /**
   * The saved windows the frame was started with, until they are back:
   * until then (or `DESK_RESTORE_WAIT_MS` after the frame's first report)
   * the desk does not save what it shows over them.
   */
  let deskTarget:
    | { desk: DeskLayout; hrefOf: (id: string) => string | undefined }
    | undefined =
    deskRestore && savedDesk
      ? { desk: savedDesk, hrefOf: bootHref }
      : undefined;
  let deskWait: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => clearTimeout(deskWait));
  const awaitDesk = (
    saved: DeskLayout,
    href: (id: string) => string | undefined
  ) => {
    clearTimeout(deskWait);
    deskWait = undefined;
    deskTarget = { desk: saved, hrefOf: href };
  };
  /** Saves the windows the frame reported last, once they settle. */
  const writeDesk = debounce(() => {
    const report = frame.state.windows;
    if (!report || !desk() || intro() || deskTarget) return;
    keepDesk(deskFromReport(report.windows));
  }, DESK_SAVE_MS);
  /** The frame is alive: the saved windows get a while to come back. */
  const armDeskSave = () => {
    if (!deskTarget || deskWait !== undefined) return;
    deskWait = setTimeout(() => {
      deskTarget = undefined;
      writeDesk();
    }, DESK_RESTORE_WAIT_MS);
  };
  /** Every window report: saved (debounced) once the saved desk is back. */
  const saveDeskSoon = (report: VariantWindowsMessage) => {
    if (!desk() || intro()) return;
    if (
      deskTarget &&
      deskMatches(deskTarget.desk, report.windows, deskTarget.hrefOf)
    ) {
      clearTimeout(deskWait);
      deskTarget = undefined;
    }
    writeDesk();
  };

  /** The floating frame's element, for launcher boxes in its pixels. */
  let deskFrame: HTMLDivElement | undefined;
  const windowOpen = createWindowOpenTracker('warmthunder');
  const windows = () => frame.windows();
  /** Follow-up ops that wait for a window the frame has not reported yet. */
  const waiter = createWindowWaiter(windows);
  onCleanup(waiter.clear);
  const marks = createMemo(() => windowMarks(windows()));
  /** The window in front: the active one, else the topmost shown. */
  const frontWindow = (): VariantWindowInfo | undefined => {
    const list = windows();
    return (
      list.find((win) => win.active && win.state !== 'min') ??
      [...list].reverse().find((win) => win.state !== 'min')
    );
  };
  const deskEmpty = () =>
    frame.state.windows !== undefined &&
    !frame.state.windows.desktop &&
    windows().every((win) => win.state === 'min');

  /** A box on the page in the frame's pixels (a launcher entry's). */
  const inFrame = (rect: DOMRect | undefined): VariantRect | undefined => {
    if (!rect || !deskFrame) return undefined;
    const origin = deskFrame.getBoundingClientRect();
    return {
      left: rect.left - origin.left,
      top: rect.top - origin.top,
      width: rect.width,
      height: rect.height,
    };
  };
  /** Module `id`'s launcher entry, in the frame's pixels. */
  const launcherBox = (id: string | undefined): VariantRect | undefined => {
    if (!id) return undefined;
    const entry = document.querySelector(`[data-kit-launch="${id}"]`);
    return inFrame(entry?.getBoundingClientRect());
  };

  // --- Soft cap: at most `WINDOW_SOFT_CAP` windows without asking ----------

  const [capAsk, setCapAsk] = createSignal<CapAsk>();
  /**
   * Opens one more window, or first asks to close the least recently used
   * minimized one when the desk holds the soft cap; with none minimized it
   * opens anyway and says so (the cap is soft).
   */
  const openCapped = (open: () => void) => {
    const choice = capChoice(windows(), recentWindows(recent, windows()));
    if (choice.kind === 'open') {
      open();
      return;
    }
    if (choice.kind === 'over') {
      open();
      notify(t('demoVariants.wtToastWindowCap'));
      return;
    }
    const win = windows().find((each) => each.pane === choice.pane);
    const id = win ? windowId(win) : undefined;
    setCapAsk({
      pane: choice.pane,
      title: win?.title || (id ? label(id) : ''),
      open,
    });
  };
  const answerCap = (answer: 'close' | 'open' | 'cancel') => {
    const ask = capAsk();
    setCapAsk(undefined);
    if (!ask || answer === 'cancel') return;
    if (answer === 'close') frame.window({ op: 'close', pane: ask.pane });
    ask.open();
  };

  /**
   * A kit view's window on the desk: its window comes forward, or a new one
   * opens at the view's route (`/wt-native/<view>`), in the frame like any
   * Macro window.
   */
  const openNativeWindow = (
    id: string,
    from: WindowOpenFrom,
    box?: VariantRect
  ) => {
    const view = windowView(id);
    if (!view) return;
    const mark = marks()[id];
    const open = () => {
      const trace = windowOpen.start(id, {
        mark,
        newWindow: false,
        from,
        kind: 'native',
      });
      frame.window(
        { op: 'native', view, from: box ?? launcherBox(id) },
        { trace }
      );
      logEntry('demoVariants.wtLogWindowOpen', label(id));
    };
    if (mark) open();
    else openCapped(open);
  };

  /**
   * A launcher press on the desk: open a new window, bring the module's
   * window forward (out of the launcher when minimized) or, on the one in
   * front, take it home (`launchAction`).
   */
  const launch = (
    id: string,
    press: LaunchPress,
    from: WindowOpenFrom = 'launcher'
  ) => {
    setRuntime({ overlay: false, moreOpen: false });
    stopPlay();
    finishIntro();
    if (!isLive(id)) {
      openNativeWindow(id, from, inFrame(press.from));
      return;
    }
    const newWindow = press.split || press.newWindow === true;
    const action = launchAction(marks()[id], { newWindow });
    if (action === 'home') {
      frame.send({ type: VARIANT_VIEW, viewId: id });
      return;
    }
    openModuleWindow(id, from, { newWindow, box: inFrame(press.from) });
  };

  /**
   * Module `id`'s window: a new one (`newWindow`, or when it has none, under
   * the soft cap), else its window comes forward, flying in from `box` (its
   * launcher entry by default).
   */
  const openModuleWindow = (
    id: string,
    from: WindowOpenFrom,
    options: { newWindow?: boolean; box?: VariantRect } = {}
  ) => {
    const mark = marks()[id];
    const newWindow = options.newWindow === true;
    const open = () => {
      const trace = windowOpen.start(id, { mark, newWindow, from });
      frame.window(
        {
          op: 'open',
          viewId: id,
          newWindow,
          from: options.box ?? launcherBox(id),
        },
        { trace }
      );
      logEntry(
        newWindow
          ? 'demoVariants.wtLogWindowNew'
          : 'demoVariants.wtLogWindowOpen',
        label(id)
      );
    };
    if (mark && !newWindow) open();
    else openCapped(open);
  };

  /**
   * Once the frame reports module `id`'s window, it snaps right and the
   * window of `beside` (when it has one) snaps left: the introduction's
   * and the play-through's two windows side by side.
   */
  const snapBeside = (id: string, beside: string) =>
    waiter.wait(id, (win) => {
      frame.window({ op: 'snap', pane: win.pane, zone: 'right' });
      const left = windowOf(windows(), beside);
      if (left && left.pane !== win.pane)
        frame.window({ op: 'snap', pane: left.pane, zone: 'left' });
    });

  /** A window op on the window in front, if there is one. */
  const onFront = (run: (win: VariantWindowInfo) => void) => {
    const win = frontWindow();
    if (win) run(win);
  };
  const minimizeFront = () =>
    onFront((win) =>
      frame.window({
        op: 'minimize',
        pane: win.pane,
        from: launcherBox(windowId(win)),
      })
    );
  const snapFront = (dir: VariantSnapKey) =>
    onFront((win) => {
      const action = snapKeyAction(dir, win);
      if (action === 'left' || action === 'right')
        frame.window({ op: 'snap', pane: win.pane, zone: action });
      else if (action === 'minimize') minimizeFront();
      else frame.window({ op: action, pane: win.pane });
    });
  const toggleOverview = () =>
    frame.window({
      op: 'overview',
      on: !(frame.state.windows?.overview ?? false),
    });
  const toggleDesktop = () =>
    frame.window({
      op: 'desktop',
      on: !(frame.state.windows?.desktop ?? false),
    });

  /** The windows, most recently used first (Alt+` steps through them). */
  let recent: string[] = [];
  let cycleTimer: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => clearTimeout(cycleTimer));
  const endCycle = () => {
    clearTimeout(cycleTimer);
    cycleTimer = undefined;
    setRuntime('cycle', undefined);
    recent = recentWindows(recent, windows());
  };
  /**
   * Alt+`: the strip shows while Alt is held and steps to the next window
   * (back: the previous). Nothing in the frame moves until Alt is let go
   * (`commitCycle`), so a minimized window stepped past stays minimized.
   */
  const cycleWindows = (back: boolean) => {
    const running = runtime.cycle;
    const order = running?.order ?? recentWindows(recent, windows());
    if (order.length < 2) return;
    const step = back ? -1 : 1;
    const index = ((running?.index ?? 0) + step + order.length) % order.length;
    setRuntime('cycle', { order, index });
  };
  /** Alt let go: the window the strip points at comes forward, once. */
  const commitCycle = () => {
    const cycle = runtime.cycle;
    if (!cycle) return;
    const pane = cycle.order[cycle.index];
    // Index 0 is the window in front when the cycle began.
    if (pane && cycle.index !== 0) frame.window({ op: 'focus', pane });
    endCycle();
  };
  /** Escape on the strip: it goes, and nothing was focused yet. */
  const cancelCycle = endCycle;
  /** The page lost focus while cycling: commit unless Alt's release comes. */
  const blurCycle = () => {
    if (!runtime.cycle) return;
    clearTimeout(cycleTimer);
    cycleTimer = setTimeout(commitCycle, CYCLE_BLUR_MS);
  };
  const cycleItems = (cycle: WindowCycle): CycleItem[] =>
    cycle.order.map((pane) => {
      const win = windows().find((each) => each.pane === pane);
      const id = win?.viewId;
      return {
        pane,
        title: win?.title || (id ? label(id) : ''),
        meta: id ? tabMeta(id) : undefined,
      };
    });

  /** The frame's windows: marks, the open span, the recent order. */
  const onWindows = (report: VariantWindowsMessage) => {
    frame.windowsReport(report);
    const list = windows();
    windowOpen.report(list);
    waiter.report(list);
    keepDeskCalm(list);
    if (!runtime.cycle) recent = recentWindows(recent, list);
    saveDeskSoon(report);
    // The module in front is the arrangement's: a restart at the phone
    // width opens there.
    const front = list.find((win) => win.active && win.state !== 'min');
    const id = front?.viewId;
    if (!id || intro() || id === state.active || !isLive(id)) return;
    frame.follow(id);
    setState('active', id);
    persist();
  };

  /** Focus on the desk: the launcher steps aside, the front window fills. */
  const focusDesk = (on: boolean) => {
    if (on) {
      const win = frontWindow();
      if (win?.state === 'normal') {
        frame.window({ op: 'maximize', pane: win.pane });
        setRuntime('focusPane', win.pane);
      }
      return;
    }
    const pane = runtime.focusPane;
    setRuntime('focusPane', undefined);
    const win = windows().find((each) => each.pane === pane);
    if (pane && win?.state === 'max') frame.window({ op: 'restore', pane });
  };

  /** A window key, pressed on the page or passed on by the frame. */
  const runWindowKey = (
    key: Extract<
      WtKey,
      { key: 'cycle' | 'snap' | 'minimize' | 'close' | 'overview' | 'desktop' }
    >
  ) => {
    if (!desk()) return;
    stopPlay();
    finishIntro();
    if (key.key === 'cycle') cycleWindows(key.back);
    else if (key.key === 'snap') snapFront(key.dir);
    else if (key.key === 'minimize') minimizeFront();
    else if (key.key === 'close')
      onFront((win) => frame.window({ op: 'close', pane: win.pane }));
    else if (key.key === 'overview') toggleOverview();
    else toggleDesktop();
  };

  const WINDOW_LABELS: Record<WindowCommandLabel, TranslationKey> = {
    next: 'demoVariants.wtCmdWindowNext',
    overview: 'demoVariants.wtCmdWindowOverview',
    desktop: 'demoVariants.wtCmdWindowDesktop',
    minimize: 'demoVariants.wtCmdWindowMinimize',
    maximize: 'demoVariants.wtCmdWindowMaximize',
    left: 'demoVariants.wtCmdWindowLeft',
    right: 'demoVariants.wtCmdWindowRight',
    close: 'demoVariants.wtCmdWindowClose',
    cascade: 'demoVariants.wtCmdArrangeCascade',
    tile: 'demoVariants.wtCmdArrangeTile',
    halves: 'demoVariants.wtCmdArrangeHalves',
    maxAll: 'demoVariants.wtCmdArrangeMax',
    undo: 'demoVariants.wtCmdWindowUndo',
    redo: 'demoVariants.wtCmdWindowRedo',
  };
  /** The palette's next window: one step, committed at once (no Alt held). */
  const nextWindow = () => {
    cycleWindows(false);
    commitCycle();
  };
  const deskCommands = (): WtCommand[] =>
    windowCommands(
      {
        next: nextWindow,
        overview: toggleOverview,
        desktop: toggleDesktop,
        minimize: minimizeFront,
        maximize: () =>
          onFront((win) => frame.window({ op: 'maximize', pane: win.pane })),
        snap: (side: 'left' | 'right') => snapFront(side),
        close: () =>
          onFront((win) => frame.window({ op: 'close', pane: win.pane })),
        arrange: (mode: VariantArrange) =>
          frame.window({ op: 'arrange', mode }),
        undo: () => frame.window({ op: 'undo' }),
        redo: () => frame.window({ op: 'redo' }),
      },
      (key) => t(WINDOW_LABELS[key])
    );

  // --- Introduction ---------------------------------------------------------

  /** A window step whose window never came: its clock runs anyway. */
  const [introLate, setIntroLate] = createSignal<IntroRun>();
  let introWait: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => clearTimeout(introWait));

  /**
   * Ends the introduction. In the tab layout the arrangement is as it was
   * before; on the desk the windows it opened stay, the overview closes and
   * they are saved as the desk.
   */
  const finishIntro = () => {
    if (!intro()) return;
    clearTimeout(introWait);
    waiter.clear();
    setIntro(undefined);
    if (!state.introSeen) {
      setState('introSeen', true);
      persist();
    }
    if (!desk()) return;
    if (frame.state.windows?.overview)
      frame.window({ op: 'overview', on: false });
    writeDesk();
  };
  /** The desk's last card: every window goes into the launcher, then it ends. */
  const startEmpty = () => {
    for (const win of windows())
      if (win.state !== 'min')
        frame.window({
          op: 'minimize',
          pane: win.pane,
          from: launcherBox(windowId(win)),
        });
    finishIntro();
  };
  /** The calm steps keep the desk clear: any window shown goes, quietly. */
  const keepDeskCalm = (list: readonly VariantWindowInfo[]) => {
    const kind = introStep()?.kind;
    if (!desk() || (kind !== 'calm' && kind !== 'rail')) return;
    for (const win of list)
      if (win.state !== 'min') frame.window({ op: 'minimize', pane: win.pane });
  };
  /** What a step of the desk's introduction does in the frame. */
  const runDeskIntroStep = (step: IntroStep | undefined) => {
    if (!step) return;
    if (step.kind === 'calm' || step.kind === 'rail') keepDeskCalm(windows());
    else if (step.kind === 'window') openModuleWindow(step.id, 'intro');
    else if (step.kind === 'beside') {
      openModuleWindow(step.id, 'intro');
      snapBeside(step.id, step.with);
    } else if (step.kind === 'native') openNativeWindow(step.id, 'intro');
    else if (step.kind === 'overview')
      frame.window({ op: 'overview', on: true });
    else if (step.kind === 'done' && frame.state.windows?.overview)
      frame.window({ op: 'overview', on: false });
  };
  /** Moves the introduction to `run`; on the desk its step acts there. */
  const goIntro = (run: IntroRun) => {
    clearTimeout(introWait);
    setIntro(run);
    if (!desk()) return;
    const step = run.steps[run.index];
    runDeskIntroStep(step);
    if (introWindow(step))
      introWait = setTimeout(() => setIntroLate(run), INTRO_WINDOW_WAIT_MS);
  };
  const advanceIntro = () => {
    const run = intro();
    if (!run) return;
    const next = advanceIntroRun(run);
    if (next) goIntro(next);
    else finishIntro();
  };
  const startIntro = () => {
    setDialog(undefined);
    setRuntime('focus', false);
    stopPlay();
    goIntro(
      startIntroRun(
        liveIds(),
        desk() ? 'windows' : 'tabs',
        dragPolicy(runtime.width)
      )
    );
  };
  // A desk introduction that starts with the kit: its first step acts too
  // (the frame holds ops until its bridge is alive).
  onMount(() => {
    const run = intro();
    if (run && desk()) runDeskIntroStep(run.steps[run.index]);
  });
  /**
   * The step whose clock may run: a tab step waits until the frame has
   * drawn and shows the tab, and a window step on the desk until the frame
   * reports its window (or `INTRO_WINDOW_WAIT_MS`), so each module gets its
   * full time on screen.
   */
  const introClock = createMemo(() => {
    const run = intro();
    const step = run?.steps[run.index];
    if (!run || !step) return undefined;
    const shown = frame.state.painted || frame.state.ready;
    const waiting =
      !frame.state.nav || frame.state.pending !== undefined || !shown;
    if (step.kind === 'tab' && waiting) return undefined;
    const id = desk() ? introWindow(step) : undefined;
    if (id && !windowOf(windows(), id) && introLate() !== run) return undefined;
    return run;
  });
  // The introduction's clock is the outside system: each step that moves on
  // by itself schedules the next.
  createEffect(
    on(introClock, (run) => {
      const delay = introDelay(run?.steps[run.index]);
      if (delay === undefined) return;
      const timer = setTimeout(advanceIntro, delay);
      onCleanup(() => clearTimeout(timer));
    })
  );

  // --- Arrangement ----------------------------------------------------------

  /** Every change of arrangement: undoable, logged and saved. */
  const change = (
    title: TranslationKey,
    detail: string,
    mutate: (draft: WtState) => void
  ) => {
    batch(() => {
      // Arranging anything takes over from the introduction.
      finishIntro();
      setStacks(recordChange(stacks(), snapshot()));
      setState(produce(mutate));
    });
    logEntry(title, detail);
    persist();
  };

  const restore = (next: WtState) => {
    // Undo puts the arrangement back, not the tab in front, and never
    // brings a finished introduction back.
    setState(
      reconcile({
        ...next,
        introSeen: state.introSeen,
        active: state.active,
        split: validSplit(state.active, next.split),
      })
    );
    persist();
  };
  const undo = () => {
    const step = undoChange(stacks(), snapshot());
    if (!step) {
      notify(t('demoVariants.wtToastNothingUndo'));
      return;
    }
    setStacks(step.stacks);
    restore(step.restore);
    notify(t('demoVariants.wtToastUndo'));
  };
  const redo = () => {
    const step = redoChange(stacks(), snapshot());
    if (!step) {
      notify(t('demoVariants.wtToastNothingRedo'));
      return;
    }
    setStacks(step.stacks);
    restore(step.restore);
    notify(t('demoVariants.wtToastRedo'));
  };

  const label = (id: string) => tabMeta(id).label();

  /** Brings `id` to the front: a tab switch, logged and saved, not undone. */
  const selectTab = (id: string) => {
    // Every way a tab comes forward on the phone joins its Windows sheet.
    notePhoneWindow(state.active);
    notePhoneWindow(id);
    if (id === state.active) return;
    const from = state.active;
    // A native view, or the module the frame shows already, needs no press.
    const instant = !isLive(id) || frame.at() === id;
    setState(pickTab(state, id));
    setRuntime('focusedPane', 'a');
    logEntry('demoVariants.wtLogTab', label(id));
    persist();
    if (instant) frame.instant(id, from);
  };

  const setSplit = (id: string) => {
    if (!canSplit(state.active, id, stageEnv())) return;
    change('demoVariants.wtLogSplit', label(id), (draft) => {
      draft.split = validSplit(draft.active, id);
    });
  };
  const closeSplit = () => {
    if (!state.split) return;
    setRuntime('focusedPane', 'a');
    change('demoVariants.wtLogSplitClose', label(state.split), (draft) => {
      draft.split = null;
    });
  };

  /** A rail press: open the tab; again on the one in front, a module goes home. */
  const openTab = (id: string, options: LaunchPress) => {
    stopPlay();
    if (desk()) {
      launch(id, options);
      return;
    }
    setRuntime({ overlay: false, moreOpen: false });
    // Phones show one pane: no split there.
    if (options.split && !compact()) {
      splitTab(id);
      return;
    }
    const wasIntro = intro() !== undefined;
    const home = id === state.active && isLive(id) && frame.at() === id;
    batch(() => {
      finishIntro();
      selectTab(id);
    });
    if (home && !wasIntro) frame.send({ type: VARIANT_VIEW, viewId: id });
  };

  /**
   * Shift: a live tab beside a live one is Macro's own split, inside the
   * frame; any other pair stands beside on the stage. Again on the tab
   * beside, the split closes.
   */
  const splitTab = (id: string) => {
    if (id === state.active || compact()) return;
    if (id === state.split) {
      closeSplit();
      return;
    }
    if (isLive(id) && frameTab() !== undefined) {
      finishIntro();
      frame.send({ type: VARIANT_VIEW, viewId: id, split: true });
      return;
    }
    if (canSplit(state.active, id, stageEnv())) setSplit(id);
    else openTab(id, { split: false });
  };

  const splitCandidates = (id: string) =>
    orderedTabs(groups()).filter((other) => canSplit(id, other, stageEnv()));

  const stepTabs = (step: 1 | -1) => {
    const id = stepTab(state.active, step, groups());
    if (id) openTab(id, { split: false });
  };
  const openNumber = (n: number) => {
    const id = tabAt(n, groups());
    if (!id) return;
    if (desk()) launch(id, { split: false }, 'key');
    else openTab(id, { split: false });
  };

  const toggleFocus = () => {
    // A phone has no rail to step aside: no Focus there.
    if (compact()) return;
    finishIntro();
    const on = !runtime.focus;
    setRuntime('focus', on);
    if (desk()) focusDesk(on);
  };
  const toggleRail = () =>
    change(
      state.railCollapsed
        ? 'demoVariants.wtLogRailExpand'
        : 'demoVariants.wtLogRailCollapse',
      '',
      (draft) => {
        draft.railCollapsed = !draft.railCollapsed;
      }
    );

  /** Macro's own Search or New, in the frame, which comes forward first. */
  const frameCommand = (command: VariantCommand) => {
    setRuntime({ overlay: false, moreOpen: false });
    if (desk()) finishIntro();
    else if (frameTab() === undefined) openTab(frame.at(), { split: false });
    else finishIntro();
    frame.command(command);
  };

  const toggleFocusBlur = () => {
    const blur = !state.settings.focusBlur;
    updateSettings({ focusBlur: blur });
    notify(
      blur
        ? t('demoVariants.wtToastFocusOn')
        : t('demoVariants.wtToastFocusOff')
    );
  };

  const setWallpaper = (id: WtWallpaperId) => {
    change(
      'demoVariants.wtLogWallpaper',
      t(WALLPAPERS[id].nameKey),
      (draft) => {
        draft.wallpaper = id;
      }
    );
  };
  const nextWallpaper = () => {
    const index = WALLPAPER_IDS.indexOf(state.wallpaper);
    const id = WALLPAPER_IDS[(index + 1) % WALLPAPER_IDS.length] ?? 'alpine';
    setWallpaper(id);
    notify(
      t('demoVariants.wtToastWallpaper', { name: t(WALLPAPERS[id].nameKey) })
    );
  };

  const updateSettings = (patch: Partial<WtSettings>) => {
    change('demoVariants.wtLogSettings', '', (draft) => {
      Object.assign(draft.settings, patch);
    });
  };

  const reset = () => {
    change('demoVariants.wtLogReset', '', (draft) => {
      // A reset puts the tabs back; the introduction stays seen (Settings
      // shows it again on request).
      Object.assign(draft, { ...defaultState(), introSeen: draft.introSeen });
    });
    setRuntime('focus', false);
    notify(t('demoVariants.wtToastReset'));
  };

  const theme = () => {
    if (state.settings.theme !== 'auto') return state.settings.theme;
    return systemDark() ? 'dark' : 'light';
  };
  const toggleTheme = () =>
    updateSettings({ theme: theme() === 'dark' ? 'light' : 'dark' });

  // --- Brand and assistant -------------------------------------------------

  /**
   * What the applied kit lends the shell, unless the person turned it off;
   * its name for the settings' switch (followed or not); the assistant.
   */
  const kitBrand = useKitBrand({
    follow: () => state.settings.followBrand,
    theme,
  });
  const brand = kitBrand.brand;
  const brandName = kitBrand.name;
  const assistant = kitBrand.assistant;
  const processSteps = () => shownProcessSteps(demoRouteShown);

  /** Opens `path` in the live tab `tabId`: the tab comes forward with it. */
  const openRoute = (tabId: string, path: string) => {
    if (desk()) {
      openDeskRoute(tabId, path);
      return;
    }
    routeNext = { tab: tabId, path };
    batch(() => {
      finishIntro();
      selectTab(tabId);
    });
    // The tab was in front already: the route opens in place.
    if (!routeNext) return;
    routeNext = undefined;
    frame.send({ type: VARIANT_ROUTE, path });
  };
  /**
   * On the desk: `path` opens in the module's window, which comes forward
   * first (a new one when it has none).
   */
  const openDeskRoute = (tabId: string, path: string) => {
    finishIntro();
    const mark = marks()[tabId];
    const pane = mark?.panes.at(-1);
    const start = () =>
      windowOpen.start(tabId, { mark, newWindow: false, from: 'process' });
    if (pane) {
      const trace = start();
      frame.window({ op: 'focus', pane, from: launcherBox(tabId) });
      frame.window({ op: 'route', path }, { trace });
      return;
    }
    openCapped(() =>
      frame.window(
        { op: 'route', path, newWindow: true, from: launcherBox(tabId) },
        { trace: start() }
      )
    );
  };
  /** A step of the process: its module's window (or tab) at its route. */
  const runProcessStep = (step: WtProcessStep) => {
    setProgress((progress) => startStep(progress, step.id));
    openRoute(step.module, step.route);
  };
  const openProcessStep = (step: WtProcessStep) => {
    stopPlay();
    setAssistantOpen(false);
    runProcessStep(step);
    notify(
      t('demoVariants.wtToastProcess', {
        name: assistant().name,
        step: t(step.labelKey),
      })
    );
  };

  /**
   * One move of the play-through: the step comes forward; on the desk the
   * second step's window snaps right, with the first one's beside it on the
   * left, once the frame reports it.
   */
  const playMove = (move: ProcessMove<WtProcessStep>) => {
    runProcessStep(move.step);
    const beside = move.beside;
    // A narrow tablet fills the desk with each window: none stand beside.
    if (!desk() || !beside || !canStandBeside(dragPolicy(runtime.width)))
      return;
    snapBeside(move.step.module, beside);
  };
  /** Plays the whole process, or stops it while it runs. */
  const togglePlay = () => {
    if (play()) {
      stopPlay();
      return;
    }
    const moves = processPlay(processSteps());
    const first = moves[0];
    if (!first) return;
    finishIntro();
    setProgress(NO_PROGRESS);
    setPlay({ moves, index: 0 });
    playMove(first);
  };
  const advancePlay = () => {
    const run = play();
    if (!run) return;
    const index = run.index + 1;
    const move = run.moves[index];
    if (!move) {
      setPlay(undefined);
      setProgress(finishProcess);
      notify(
        t('demoVariants.wtToastProcessPlayed', { name: assistant().name })
      );
      return;
    }
    setPlay({ ...run, index });
    playMove(move);
  };
  // The play-through's clock is the outside system: each move schedules
  // the next.
  createEffect(
    on(play, (run) => {
      if (!run) return;
      const timer = setTimeout(advancePlay, PROCESS_PLAY_MS);
      onCleanup(() => clearTimeout(timer));
    })
  );

  const showSplit = () => {
    if (desk()) {
      finishIntro();
      openNativeWindow(NATIVE_TABS[0]?.id ?? 'board', 'launcher');
      return;
    }
    const liveTab = liveIds().includes('tasks') ? 'tasks' : liveIds()[0];
    const native = NATIVE_TABS[0]?.id ?? 'board';
    batch(() => {
      finishIntro();
      if (liveTab) selectTab(liveTab);
      if (canSplit(state.active, native, stageEnv())) setSplit(native);
      else selectTab(native);
    });
  };

  // --- Commands ------------------------------------------------------------

  const tabCommands = (): WtCommand[] =>
    orderedTabs(groups()).map((id) => {
      const meta = tabMeta(id);
      const number = tabNumber(id, groups());
      return {
        id: `open-${id}`,
        icon: meta.icon ?? 'window',
        label: meta.label,
        hint: () =>
          meta.mood() ??
          (meta.kind === 'live'
            ? t('demoVariants.wtKindLive')
            : t('demoVariants.wtKindNative')),
        keywords: [id, hrefOf(id)],
        shortcut: number ? `Alt ${number}` : undefined,
        run: () => openTab(id, { split: false }),
      };
    });

  const systemCommands = (): WtCommand[] => [
    {
      id: 'assistant',
      icon: 'chat',
      label: () => assistantLabel(assistant()),
      hint: () => t('demoVariants.wtAssistantHint'),
      keywords: [
        assistant().name,
        'assistent',
        'assistant',
        'ki',
        'ai',
        'ablauf',
        'process',
      ],
      run: () => setAssistantOpen(true),
    },
    ...processSteps().map(
      (step): WtCommand => ({
        id: `process-${step.id}`,
        icon: step.icon,
        label: () => t(step.labelKey),
        hint: () => t(step.hintKey),
        keywords: step.keywords,
        run: () => openProcessStep(step),
      })
    ),
    {
      id: 'process-play',
      icon: 'arrow',
      label: () =>
        play()
          ? t('demoVariants.wtProcessStop')
          : t('demoVariants.wtProcessPlay'),
      hint: () => t('demoVariants.wtProcessTitle'),
      keywords: ['ablauf', 'process', 'abspielen', 'play', 'prozess'],
      run: togglePlay,
    },
    {
      id: 'search',
      icon: 'search',
      label: () => t('demoVariants.wtSearch'),
      keywords: ['search', 'suchen', 'find', 'finden'],
      run: () => frameCommand('search'),
    },
    {
      id: 'new',
      icon: 'plus',
      label: () => t('demoVariants.wtNew'),
      keywords: ['new', 'neu', 'create', 'erstellen'],
      run: () => frameCommand('create'),
    },
    {
      id: 'next-tab',
      icon: 'chevron',
      label: () => t('demoVariants.wtCmdNextTab'),
      keywords: ['next', 'weiter', 'tab', 'switch', 'wechseln'],
      run: () => stepTabs(1),
    },
    {
      id: 'prev-tab',
      icon: 'left',
      label: () => t('demoVariants.wtCmdPrevTab'),
      keywords: ['previous', 'zurück', 'vorheriger', 'tab'],
      run: () => stepTabs(-1),
    },
    ...(desk() ? deskCommands() : []),
    {
      id: 'split',
      icon: 'split',
      label: () =>
        state.split
          ? t('demoVariants.wtSplitClose')
          : t('demoVariants.wtSplitOpen'),
      keywords: ['split', 'teilen', 'nebeneinander', 'side by side', 'zwei'],
      run: () => {
        if (state.split) {
          closeSplit();
          return;
        }
        const [first] = splitCandidates(state.active);
        if (first) setSplit(first);
      },
    },
    {
      id: 'focus',
      icon: 'expand',
      label: () =>
        runtime.focus
          ? t('demoVariants.wtFocusOff')
          : t('demoVariants.wtFocusOn'),
      keywords: ['focus', 'fokus', 'vollbild', 'full', 'groß'],
      shortcut: 'Alt F',
      run: toggleFocus,
    },
    {
      id: 'rail',
      icon: 'left',
      label: () =>
        state.railCollapsed
          ? t('demoVariants.wtRailExpand')
          : t('demoVariants.wtRailCollapse'),
      keywords: ['rail', 'sidebar', 'leiste', 'seitenleiste', 'navigation'],
      run: toggleRail,
    },
    {
      id: 'intro',
      icon: 'info',
      label: () => t('demoVariants.wtCmdIntro'),
      keywords: [
        'intro',
        'einstieg',
        'tour',
        'onboarding',
        'welcome',
        'willkommen',
        'start',
      ],
      run: startIntro,
    },
    {
      id: 'focus-blur',
      icon: 'layers',
      label: () =>
        state.settings.focusBlur
          ? t('demoVariants.wtCmdFocusBlurOff')
          : t('demoVariants.wtCmdFocusBlurOn'),
      keywords: ['blur', 'unschärfe', 'tiefe', 'depth', 'weich', 'soft'],
      run: toggleFocusBlur,
    },
    {
      id: 'wallpaper',
      icon: 'sun',
      label: () => t('demoVariants.wtCmdWallpaper'),
      keywords: ['mood', 'stimmung', 'wallpaper', 'hintergrund'],
      run: nextWallpaper,
    },
    {
      id: 'theme',
      icon: 'moon',
      label: () => t('demoVariants.wtCmdTheme'),
      keywords: ['dark', 'dunkel', 'light', 'hell', 'theme', 'nacht'],
      run: toggleTheme,
    },
    {
      id: 'settings',
      icon: 'settings',
      label: () => t('demoVariants.wtCmdSettings'),
      keywords: ['settings', 'einstellungen', 'preferences'],
      run: () => setDialog('settings'),
    },
    {
      id: 'history',
      icon: 'history',
      label: () => t('demoVariants.wtCmdHistory'),
      keywords: ['history', 'verlauf', 'log'],
      run: () => setDialog('history'),
    },
    {
      id: 'undo',
      icon: 'undo',
      label: () => t('demoVariants.wtCmdUndo'),
      keywords: ['undo', 'rückgängig', 'zurück'],
      shortcut: '⌘Z',
      run: undo,
    },
    {
      id: 'redo',
      icon: 'redo',
      label: () => t('demoVariants.wtCmdRedo'),
      keywords: ['redo', 'wiederholen'],
      shortcut: '⇧⌘Z',
      run: redo,
    },
    {
      id: 'exit',
      icon: 'exit',
      label: () => t('demoVariants.wtCmdExit'),
      keywords: ['macro', 'exit', 'back', 'zurück', 'verlassen'],
      run: () => props.onExit(),
    },
  ];

  // --- Keys -------------------------------------------------------------------

  /**
   * Escape: the window strip goes (nothing was focused yet), the overview
   * leaves, the process play-through stops, a tablet's open rail closes,
   * the introduction ends, the soft cap's question goes, else Focus. It
   * never closes a window.
   */
  const pressEscape = (): boolean => {
    if (runtime.cycle) {
      cancelCycle();
      return true;
    }
    if (desk() && frame.state.windows?.overview) {
      frame.window({ op: 'overview', on: false });
      return true;
    }
    if (play()) {
      stopPlay();
      return true;
    }
    if (runtime.overlay) {
      setRuntime('overlay', false);
      return true;
    }
    if (intro()) {
      finishIntro();
      return true;
    }
    if (capAsk()) {
      answerCap('cancel');
      return true;
    }
    if (runtime.focus) {
      setRuntime('focus', false);
      if (desk()) focusDesk(false);
      return true;
    }
    return false;
  };

  /** A page key the shell takes for itself (Escape aside). */
  const runKey = (key: Exclude<WtKey, { key: 'escape' }>) => {
    if (key.key === 'palette') setDialog('palette');
    else if (key.key === 'undo') undo();
    else if (key.key === 'redo') redo();
    else if (key.key === 'focus') toggleFocus();
    else if (key.key === 'tab') openNumber(key.n);
    else runWindowKey(key);
  };

  /** The page keys the frame passes on while it has focus. */
  const onFrameKey = (key: VariantKey) => {
    if (dialog() || runtime.moreOpen) return;
    if (key.key === 'tab') openNumber(key.n);
    else if (key.key === 'focus') toggleFocus();
    else if (key.key === 'escape') pressEscape();
    // Alt let go inside the floating frame: the cycle commits.
    else if (key.key === 'cycle-end') commitCycle();
    // The window keys come only from a floating frame (the desk).
    else runWindowKey(key);
  };

  // --- Outside systems: size, keys, scheme, bridge --------------------------

  onMount(() => {
    const bridge = startVariantBridge(getDemoStore());
    const stopListening = bridge.onApplied(bumpRevision);

    const onResize = () => {
      const width = window.innerWidth;
      const phone = width <= COMPACT_MAX_WIDTH;
      const crossed = phone !== compact();
      batch(() => {
        setRuntime('width', width);
        if (!railIsTablet(width)) setRuntime('overlay', false);
        if (!phone) setRuntime('moreOpen', false);
        if (phone)
          setRuntime({
            focus: false,
            focusPane: undefined,
            cycle: undefined,
          });
        if (crossed) restartFrame(phone);
      });
    };
    window.addEventListener('resize', onResize);
    onResize();

    const onKeyDown = (event: KeyboardEvent) => {
      if (dialog() || runtime.moreOpen) return;
      const key = shellKeyOf(event, { windows: desk() });
      if (!key) return;
      if (key.key === 'escape') {
        if (pressEscape()) event.preventDefault();
        return;
      }
      event.preventDefault();
      runKey(key);
    };
    window.addEventListener('keydown', onKeyDown);
    // Alt+` shows the strip while Alt is held: letting go commits it. The
    // frame passes its own Alt release on (`cycle-end`).
    const onKeyUp = (event: KeyboardEvent) => {
      if (altReleased(event)) commitCycle();
    };
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', blurCycle);

    onCleanup(() => {
      stopListening();
      bridge.stop();
      frame.dispose();
      windowOpen.dispose();
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', blurCycle);
    });
  });

  // --- Derived display -----------------------------------------------------

  const motion = () => MOTIONS[state.settings.motion];
  const rootStyle = () => ({
    ...brandStyle(brand(), state.settings.accent, state.settings.radius),
    '--radius': `${state.settings.radius}px`,
    '--gap': `${state.settings.gap}px`,
    '--blur': `${state.settings.wallpaperBlur}px`,
    '--motion': `${motion().duration}ms`,
    '--spring': `cubic-bezier(.19, ${1 + motion().elasticity / 100}, .25, 1)`,
  });
  const rail = () =>
    railMode(runtime.width, {
      railCollapsed: state.railCollapsed,
      focus: runtime.focus,
      overlay: runtime.overlay,
    });
  /** The brand: a tablet's opens the full rail over the stage. */
  const pressBrand = () => {
    if (railIsTablet(runtime.width)) setRuntime('overlay', (open) => !open);
    else toggleRail();
  };
  /** A choice from the rail or the Windows sheet closes them first. */
  const closing = (run: () => void) => () => {
    setRuntime({ overlay: false, moreOpen: false });
    run();
  };
  const split = () => panes().secondary !== undefined;
  const depth = (area: PaneArea) =>
    paneDepth(area, runtime.focusedPane, split(), state.settings.focusBlur);
  const areaOf = (id: string): PaneArea | undefined => {
    const shown = panes();
    if (shown.primary === id) return 'a';
    if (shown.secondary === id) return 'b';
    return undefined;
  };
  /** The configurator: every tab it can switch, and the switches. */
  const configProps: ConfigViewProps = {
    tabs: () =>
      [
        ...liveTabs(frame.state.nav).map((item) => item.id),
        ...NATIVE_TABS.map((tab) => tab.id).filter((id) => id !== 'config'),
      ].map((id) => ({ id, shown: isShown(id, state.hiddenTabs) })),
    toggle: (id, shown) => {
      change(
        shown ? 'demoVariants.wtLogTabShow' : 'demoVariants.wtLogTabHide',
        label(id),
        (draft) => {
          draft.hiddenTabs = shown
            ? draft.hiddenTabs.filter((each) => each !== id)
            : [...draft.hiddenTabs.filter((each) => each !== id), id];
          if (!shown && draft.active === id) {
            draft.active =
              [...liveIds(), ...NATIVE_TABS.map((tab) => tab.id)].find(
                (each) => each !== id && isShown(each, draft.hiddenTabs)
              ) ?? 'config';
          }
          if (!shown && draft.split === id) draft.split = null;
        }
      );
    },
    reset: () => {
      change('demoVariants.wtLogTabReset', '', (draft) => {
        draft.hiddenTabs = [...DEFAULT_HIDDEN_TABS];
        if (!isShown(draft.active, draft.hiddenTabs)) draft.active = 'config';
        if (draft.split && !isShown(draft.split, draft.hiddenTabs))
          draft.split = null;
      });
    },
  };
  /** Native views stay mounted once shown, so a switch back is instant. */
  const mountedNative = createMemo<string[]>((previous) => {
    const shown = [panes().primary, panes().secondary].filter(
      (id): id is string =>
        id !== undefined && !isLive(id) && !previous.includes(id)
    );
    return shown.length > 0 ? [...previous, ...shown] : previous;
  }, []);
  const frameShown = () => frame.state.painted || frame.state.ready;
  const posterTab = () => frameTab() ?? frame.at();

  // Each bar's tab is read where it renders: a bar stays mounted (with its
  // open split menu) while its tab, the route or the window size changes.
  const primaryTab = createMemo(() => panes().primary);
  const secondaryTab = createMemo(() => panes().secondary);

  /** The launcher entry marked current on the desk: the window in front. */
  const deskActive = () => {
    if (intro()) return view().active;
    const front = Object.entries(marks()).find(
      ([, mark]) => mark.state === 'front'
    );
    return front?.[0] ?? '';
  };
  /** The empty desk's starts: Mail, the first process step, the agenda. */
  const deskStarts = (): DeskStart[] => {
    const ids = liveIds();
    const first = ids.includes(FALLBACK_LIVE_TAB) ? FALLBACK_LIVE_TAB : ids[0];
    const step = processSteps()[0];
    const agenda = nativeTab('agenda')?.id ?? NATIVE_TABS[0]?.id;
    const starts: DeskStart[] = [];
    if (first)
      starts.push({
        id: first,
        meta: tabMeta(first),
        label: () => t('demoVariants.wtDeskOpen', { name: label(first) }),
        run: () => launch(first, { split: false }),
      });
    if (step)
      starts.push({
        id: `process-${step.id}`,
        meta: tabMeta(step.module),
        label: () => t(step.labelKey),
        run: () => openProcessStep(step),
      });
    if (agenda)
      starts.push({
        id: agenda,
        meta: tabMeta(agenda),
        label: () => label(agenda),
        run: () => launch(agenda, { split: false }),
      });
    return starts;
  };

  /** The introduction's card and the toasts, over the stage or the desk. */
  const overlays = () => (
    <>
      <Show when={intro()} keyed>
        {(run) => (
          <IntroCard
            step={run.steps[run.index] ?? { kind: 'calm' }}
            index={run.index}
            total={run.steps.length}
            onNext={advanceIntro}
            onSkip={finishIntro}
            onShowSplit={showSplit}
            desk={desk()}
            onStartEmpty={startEmpty}
          />
        )}
      </Show>

      <div class="wt-toasts" aria-live="polite">
        <For each={toasts()}>
          {(toast) => (
            <div class="wt-toast" role="status">
              <Icon name="check" />
              {toast.text}
            </div>
          )}
        </For>
      </div>
    </>
  );

  return (
    <KitRoot
      variant={props.variant}
      kit={props.kit}
      layout={props.layout}
      width={runtime.width}
      theme={theme()}
      data-wt-root
      data-reduced-motion={state.settings.reducedMotion ? '' : undefined}
      data-demo-trigger-hidden={rail() === 'hidden' ? undefined : ''}
      data-rail={rail()}
      data-focus={runtime.focus ? '' : undefined}
      data-intro={introStep()?.kind}
      data-reveal={state.settings.introReveal ? '' : undefined}
      style={rootStyle()}
    >
      <div class="wt-scene" aria-hidden="true">
        <div class="wt-wallpaper">
          <Landscape wallpaper={state.wallpaper} />
        </div>
        <div class="wt-shade" />
      </div>

      <Show
        when={!compact()}
        fallback={
          <>
            <TabBar
              tabs={phoneTabs(liveIds())}
              active={view().active}
              spotlight={view().spotlight}
              unread={frame.state.nav?.unread ?? {}}
              windowCount={phoneWindows().length}
              moreOpen={runtime.moreOpen}
              onTab={(id) => openTab(id, { split: false })}
              onMore={() => setRuntime('moreOpen', (open) => !open)}
            />
            <MoreSheet
              open={runtime.moreOpen}
              onClose={() => setRuntime('moreOpen', false)}
              groups={groups()}
              active={view().active}
              unread={frame.state.nav?.unread ?? {}}
              windows={phoneWindows()}
              onCloseWindow={
                phoneWindows().length > 1 ? closePhoneWindow : undefined
              }
              assistant={assistantLabel(assistant())}
              onTab={(id) => openTab(id, { split: false })}
              onSearch={() => frameCommand('search')}
              onNew={() => frameCommand('create')}
              onAssistant={closing(() => setAssistantOpen(true))}
              onSettings={closing(() => setDialog('settings'))}
              onHistory={closing(() => setDialog('history'))}
              onDemo={
                demoEntryShown()
                  ? closing(() => requestDemoShell('panel'))
                  : undefined
              }
              onExit={closing(() => props.onExit())}
            />
          </>
        }
      >
        <Launcher
          groups={groups()}
          revealed={view().revealed}
          active={desk() ? deskActive() : view().active}
          split={desk() ? null : (panes().secondary ?? null)}
          spotlight={view().spotlight}
          unread={frame.state.nav?.unread ?? {}}
          mode={rail()}
          branded={brand() !== undefined}
          onToggleRail={pressBrand}
          onTab={openTab}
          marks={desk() ? marks() : undefined}
          overview={frame.state.windows?.overview === true}
          onOverview={desk() ? toggleOverview : undefined}
          onPreload={frame.preload}
          onSearch={() => frameCommand('search')}
          onNew={() => frameCommand('create')}
          onPalette={closing(() => setDialog('palette'))}
          onSettings={closing(() => setDialog('settings'))}
          onHistory={closing(() => setDialog('history'))}
          onExit={() => props.onExit()}
          assistant={
            <AssistantChip
              persona={assistant()}
              open={assistantOpen()}
              onToggle={closing(() => setAssistantOpen((open) => !open))}
            />
          }
        />
        <Show when={rail() === 'overlay'}>
          <button
            type="button"
            class="wt-rail-scrim"
            tabIndex={-1}
            aria-label={t('demoVariants.wtRailCollapse')}
            onClick={() => setRuntime('overlay', false)}
          />
        </Show>
      </Show>

      <Show
        when={desk()}
        fallback={
          <main
            class="wt-stage"
            aria-label={t('demoVariants.wtWorkspace')}
            data-split={split() ? '' : undefined}
            data-wt-active={panes().primary}
          >
            <Show when={!compact()}>
              <StageBars
                primary={primaryTab()}
                secondary={secondaryTab()}
                routeOf={(id) =>
                  isLive(id) ? frame.state.location || undefined : undefined
                }
                candidatesOf={splitCandidates}
                focusedPane={runtime.focusedPane}
                focus={runtime.focus}
                onSplit={setSplit}
                onCloseSplit={closeSplit}
                onToggleFocus={toggleFocus}
                onFocusPane={(area) => setRuntime('focusedPane', area)}
              />
            </Show>

            <div class="wt-pane-card" style={{ 'grid-area': 'a' }} />
            <Show when={split()}>
              <div class="wt-pane-card" style={{ 'grid-area': 'b' }} />
            </Show>

            {/* The one live frame: always this element, only placed and hidden. */}
            <div
              class="wt-live-host"
              style={{
                'grid-area': panes().liveArea ?? 'a',
                visibility: panes().liveArea ? 'visible' : 'hidden',
              }}
              inert={panes().liveArea === null}
              data-wt-live-host={frameTab() ?? ''}
            >
              <div class="wt-poster" style={{ opacity: frameShown() ? 0 : 1 }}>
                <div class="wt-poster-inner">
                  <Icon name="window" />
                  <span>
                    {t('demoVariants.wtWindowOpening', {
                      name: label(posterTab()),
                    })}
                  </span>
                </div>
              </div>
              {/* A new start (the phone width crossed) loads a new frame here. */}
              <Show when={frame.start()} keyed>
                {(start) => (
                  <LiveFrame
                    kit={props.kit}
                    spanPrefix="warmthunder"
                    class="wt-live"
                    name={label(posterTab())}
                    route={start.route}
                    phone={start.phone}
                    cause={start.cause}
                    ready={frame.state.ready}
                    onPainted={frame.painted}
                    onReady={frame.ready}
                    onReload={onFrameReload}
                    onLocation={frame.location}
                    onNav={onNav}
                    onKey={onFrameKey}
                    connect={frame.connect}
                  />
                )}
              </Show>
            </div>

            <div class="wt-native-hosts">
              <For each={mountedNative()}>
                {(id) => {
                  const tab = nativeTab(id);
                  return (
                    <Show when={tab}>
                      {(found) => (
                        <div
                          class="wt-native-host"
                          style={{ 'grid-area': areaOf(id) ?? 'a' }}
                          hidden={areaOf(id) === undefined}
                          data-wt-native={id}
                          data-kit-view={id}
                        >
                          <NativeView
                            view={found().id}
                            backend={backend}
                            revision={revision}
                            changed={bumpRevision}
                            notify={notify}
                            config={configProps}
                          />
                        </div>
                      )}
                    </Show>
                  );
                }}
              </For>
            </div>

            <For each={['a', 'b'] as const}>
              {(area) => (
                <Show when={depth(area) === 'back'}>
                  <button
                    type="button"
                    class="wt-veil"
                    style={{ 'grid-area': area }}
                    aria-label={label(
                      (area === 'a' ? panes().primary : panes().secondary) ?? ''
                    )}
                    onClick={() => setRuntime('focusedPane', area)}
                  />
                </Show>
              )}
            </For>

            {overlays()}
          </main>
        }
      >
        <main
          class="wt-desk"
          aria-label={t('demoVariants.wtDesk')}
          data-wt-desk
          data-empty={deskEmpty() ? '' : undefined}
        >
          {/* The one live frame, see-through: Macro's panes are the windows. */}
          <div
            class="wt-desk-frame"
            ref={deskFrame}
            data-wt-live-host={frame.at()}
          >
            <Show when={frame.start()} keyed>
              {(start) => (
                <LiveFrame
                  kit={props.kit}
                  spanPrefix="warmthunder"
                  class="wt-live"
                  name={t('demoVariants.wtDesk')}
                  route={start.route}
                  phone={start.phone}
                  float={!start.phone}
                  cause={start.cause}
                  ready={frame.state.ready}
                  onPainted={frame.painted}
                  onReady={frame.ready}
                  onReload={onFrameReload}
                  onLocation={frame.location}
                  onNav={onNav}
                  onWindows={onWindows}
                  onKey={onFrameKey}
                  connect={frame.connect}
                />
              )}
            </Show>
          </div>
          <DeskPoster shown={frameShown()} name={label(posterTab())} />
          <Show when={frameShown() && deskEmpty() && !intro()}>
            <DeskEmpty
              starts={deskStarts()}
              assistant={
                <AssistantChip
                  persona={assistant()}
                  open={assistantOpen()}
                  onToggle={() => setAssistantOpen((open) => !open)}
                />
              }
            />
          </Show>
          <Show when={capAsk()}>
            {(ask) => (
              <DeskCapPrompt title={ask().title} onAnswer={answerCap} />
            )}
          </Show>
          <Show when={runtime.cycle}>
            {(cycle) => (
              <CycleStrip items={cycleItems(cycle())} index={cycle().index} />
            )}
          </Show>
          {overlays()}
        </main>
      </Show>

      <Show when={assistantOpen()}>
        <AssistantCard
          persona={assistant()}
          steps={processSteps()}
          progress={progress()}
          playing={play() !== undefined}
          onPlay={togglePlay}
          onStep={openProcessStep}
          onClose={() => setAssistantOpen(false)}
        />
      </Show>

      <SettingsDialog
        open={dialog() === 'settings'}
        onClose={() => setDialog(undefined)}
        settings={state.settings}
        wallpaper={state.wallpaper}
        onSettings={updateSettings}
        onWallpaper={setWallpaper}
        onReset={reset}
        onIntro={startIntro}
        brandName={brandName()}
        windows={desk()}
      />
      <HistoryDialog
        open={dialog() === 'history'}
        onClose={() => setDialog(undefined)}
        log={log()}
        canUndo={stacks().undo.length > 0}
        canRedo={stacks().redo.length > 0}
        onUndo={undo}
        onRedo={redo}
      />
      <PaletteDialog
        open={dialog() === 'palette'}
        onClose={() => setDialog(undefined)}
        tabs={tabCommands()}
        commands={systemCommands().filter(
          // On the desk, Shift opens another window: no split there.
          (command) => !(desk() && command.id === 'split')
        )}
      />
    </KitRoot>
  );
}
