/**
 * Warmthunder: Macro's navigation taken over (a UI kit variant, see
 * `../README.md` and `./README.md`).
 *
 * The rail (`tab-rail.tsx`) lists Macro's modules as tabs, as the one live
 * frame of the real app reports them, then the kit's native views over
 * Macro's API. The stage shows one tab, or two side by side (a live one
 * with a native one, or two native ones); a module's own navigation stays
 * in its Macro side panel inside the frame.
 *
 * There is exactly one live frame. It stays in one place in the document
 * for the whole session (moving an iframe loads it again): the stage moves
 * it between its grid areas and hides it, never re-parents it. A tab switch
 * presses the module in the frame (`VARIANT_VIEW`), which takes well under
 * a second; once the frame is ready, every other module's code loads at
 * idle, one at a time. The span `warmthunder.tab_switch` runs from the
 * press to the frame reporting the module (or 5 s, `timeout`).
 *
 * The shell owns the arrangement only: `state.ts` holds it, `stage.ts`
 * places it, `history.ts` keeps undo (of the arrangement, not of tab
 * switches), `commands.ts` matches the palette.
 */
import { type TranslationKey, t } from '@app/lib/i18n';
import { Telemetry } from '@macro-inc/observability';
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
import { useBrandStudio } from '../../studio/engine/store';
import { startVariantBridge } from '../frame-env';
import {
  VARIANT_COMMAND,
  VARIANT_ROUTE,
  VARIANT_VIEW,
  type VariantCommand,
  type VariantKey,
  type VariantNavMessage,
} from '../frame-messages';
import { AssistantCard, AssistantChip, assistantLabel } from './assistant';
import { brandStyle, warmthunderAssistant, warmthunderBrand } from './brand';
import {
  isLive,
  MOTIONS,
  NATIVE_TABS,
  nativeTab,
  WALLPAPER_IDS,
  WALLPAPERS,
  type WtSettings,
  type WtWallpaperId,
} from './catalog';
import type { WtCommand } from './commands';
import { httpTransport } from './data/http-transport';
import { createMacroBackend } from './data/macro-backend';
import { HistoryDialog, PaletteDialog, SettingsDialog } from './dialogs';
import {
  appendLog,
  emptyStacks,
  type LogEntry,
  recordChange,
  redoChange,
  undoChange,
} from './history';
import { Icon } from './icons';
import {
  advanceIntroRun,
  type IntroRun,
  type IntroView,
  introDelay,
  introFromFocusMode,
  introView,
  readIntroLink,
  shouldRunIntro,
  startIntroRun,
} from './intro';
import { IntroCard } from './intro-card';
import { Landscape } from './landscape';
import { type FramePost, LiveFrame } from './live-frame';
import { NativeView } from './native-views';
import { PaneBar } from './pane-frame';
import { shownProcessSteps, type WtProcessStep } from './process';
import {
  COMPACT_MAX_WIDTH,
  canSplit,
  type PaneArea,
  paneDepth,
  pickTab,
  railMode,
  type StageEnv,
  stagePanes,
} from './stage';
import {
  browserStorage,
  defaultState,
  loadState,
  saveState,
  validSplit,
  type WtState,
} from './state';
import { TabRail } from './tab-rail';
import {
  liveTabs,
  orderedTabs,
  stepTab,
  tabAt,
  tabGroups,
  tabMeta,
  tabNumber,
} from './tabs';
import './warmthunder.css';

type Dialog = 'settings' | 'history' | 'palette';

type Toast = { id: number; text: string };

type SwitchSpan = ReturnType<typeof Telemetry.span>;

/** What the page knows of the live frame and the stage, never saved. */
type Runtime = {
  /** The frame's last report; set once its bridge is alive. */
  nav?: VariantNavMessage;
  painted: boolean;
  ready: boolean;
  location: string;
  /** The live tab a switch waits for the frame to show. */
  pending?: string;
  /** Focus: the rail steps aside, the stage takes the window. */
  focus: boolean;
  focusedPane: PaneArea;
  width: number;
};

const TOAST_MS = 2600;
/** A switch the frame has not reported by now ends as timed out. */
const SWITCH_LIMIT_MS = 5000;
/** The frame's module while no live tab is in the arrangement. */
const FALLBACK_LIVE_TAB = 'mail';

function prefersDark(): boolean {
  return (
    typeof matchMedia === 'function' &&
    matchMedia('(prefers-color-scheme: dark)').matches
  );
}

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target.tagName === 'INPUT' ||
    target.tagName === 'TEXTAREA' ||
    target.tagName === 'SELECT'
  );
}

/** Runs `run` when the browser is idle; returns a cancel. */
function whenIdle(run: () => void): () => void {
  if (typeof requestIdleCallback === 'function') {
    const handle = requestIdleCallback(run, { timeout: 2000 });
    return () => cancelIdleCallback(handle);
  }
  const timer = setTimeout(run, 200);
  return () => clearTimeout(timer);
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

export function WarmthunderShell(props: { onExit: () => void }) {
  const storage = browserStorage();
  const link = readIntroLink(location.search, location.hash);
  const initial = loadState(storage);
  // `wt-reveal`, `wt-focus`, `wt-tab` and `wt-split` set the kit's own
  // settings and arrangement, as a link would.
  if (link.reveal !== undefined) initial.settings.introReveal = link.reveal;
  if (link.focusBlur !== undefined) initial.settings.focusBlur = link.focusBlur;
  const linkedTabs = applyLinkTabs(initial, link);
  if (link.reveal !== undefined || link.focusBlur !== undefined || linkedTabs)
    saveState(storage, initial);
  // The demo-wide focus mode turns the matching options on for this load;
  // a `wt-*` parameter above wins over it.
  const demoFocus = introFromFocusMode(readFocusMode());
  if (link.reveal === undefined && demoFocus.reveal !== undefined)
    initial.settings.introReveal = demoFocus.reveal;
  if (link.focusBlur === undefined && demoFocus.focusBlur !== undefined)
    initial.settings.focusBlur = demoFocus.focusBlur;
  const [state, setState] = createStore<WtState>(initial);

  const [runtime, setRuntime] = createStore<Runtime>({
    painted: false,
    ready: false,
    location: '',
    focus: false,
    focusedPane: 'a',
    width: typeof window === 'undefined' ? 1440 : window.innerWidth,
  });
  const compact = () => runtime.width <= COMPACT_MAX_WIDTH;
  const stageEnv = (): StageEnv => ({
    width: runtime.width,
    compact: compact(),
  });

  // --- Tabs -----------------------------------------------------------------

  const live = createMemo(() => liveTabs(runtime.nav));
  const groups = createMemo(() => tabGroups(live()));
  const liveIds = () => live().map((item) => item.id);
  const hrefOf = (id: string) =>
    live().find((item) => item.id === id)?.href ?? `/${id}`;

  const [intro, setIntro] = createSignal<IntroRun | undefined>(
    shouldRunIntro({
      link,
      introSeen: initial.introSeen,
      automated: navigator.webdriver === true,
    })
      ? startIntroRun(untrack(liveIds))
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
  const [systemDark, setSystemDark] = createSignal(prefersDark());
  const [assistantOpen, setAssistantOpen] = createSignal(false);

  const backend = createMacroBackend(httpTransport());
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
  const persist = () => saveState(storage, snapshot());
  const logEntry = (title: TranslationKey, detail: string) =>
    setLog(appendLog(log(), { title: t(title), detail, at: new Date() }));

  // --- The live frame -------------------------------------------------------

  /** The module the frame was started at: its first route. */
  const startTab =
    [initial.active, initial.split].find(
      (id): id is string => !!id && untrack(liveIds).includes(id)
    ) ??
    untrack(liveIds)[0] ??
    FALLBACK_LIVE_TAB;
  const startRoute = untrack(() => hrefOf(startTab));
  const startPhone = untrack(compact);
  /** The module the frame shows, or was last told to. */
  let frameAt = startTab;
  let post: FramePost | undefined;
  /** A press or route asked before the bridge was alive; the latest wins. */
  let held: { message: object; to?: string; from?: string } | undefined;
  /** A route to open in place of the next press of this tab. */
  let routeNext: { tab: string; path: string } | undefined;
  let switchSpan: SwitchSpan | undefined;
  let switchTimer: ReturnType<typeof setTimeout> | undefined;

  const openSwitchSpan = (id: string, from: string | undefined) => {
    const span = Telemetry.span('warmthunder.tab_switch');
    span.setAttr('tab.id', id);
    span.setAttr('tab.kind', tabMeta(id).kind);
    span.setAttr('tab.from', from ?? 'none');
    return span;
  };
  const endSwitch = (outcome: string) => {
    clearTimeout(switchTimer);
    if (switchSpan) {
      switchSpan.setAttr('tab.outcome', outcome);
      switchSpan.end();
      switchSpan = undefined;
    }
    if (runtime.pending !== undefined) setRuntime('pending', undefined);
  };
  /** A switch the frame has to carry out: ends when it reports the tab. */
  const startSwitch = (id: string, from: string | undefined) => {
    endSwitch('replaced');
    switchSpan = openSwitchSpan(id, from);
    setRuntime('pending', id);
    switchTimer = setTimeout(() => {
      switchSpan?.setAttr('timeout', true);
      endSwitch('timeout');
    }, SWITCH_LIMIT_MS);
  };
  /** A switch with nothing to wait for: a native view, or the frame's own. */
  const instantSwitch = (id: string, from: string) => {
    endSwitch('replaced');
    const span = openSwitchSpan(id, from);
    span.setAttr('tab.outcome', isLive(id) ? 'cached' : 'native');
    span.end();
  };

  /** Posts to the frame, or holds a press until its bridge is alive. */
  const send = (message: object, to?: string, from?: string) => {
    if (!post || !runtime.nav) {
      held = { message, to, from };
      return;
    }
    post(message);
    if (to) startSwitch(to, from);
  };
  const flushHeld = () => {
    const waiting = held;
    held = undefined;
    if (waiting) send(waiting.message, waiting.to, waiting.from);
  };
  /** Loads a module's code in the frame, without showing it. */
  const preloadTab = (id: string) => {
    if (!post || !runtime.nav || id === frameAt || !isLive(id)) return;
    post({ type: VARIANT_VIEW, viewId: id, preload: true });
  };

  /** Presses the stage's live tab in the frame, when it shows another. */
  const syncFrame = () => {
    const id = frameTab();
    if (!id || id === frameAt) return;
    const from = frameAt;
    frameAt = id;
    const route = routeNext?.tab === id ? routeNext.path : undefined;
    routeNext = undefined;
    send(
      route
        ? { type: VARIANT_ROUTE, path: route }
        : { type: VARIANT_VIEW, viewId: id },
      id,
      from
    );
  };
  // The frame is the outside system: whatever changes the stage's live tab
  // (a click, a key, the introduction, undo) presses it there.
  createEffect(on(frameTab, syncFrame));

  /** The frame moved to another module by itself: the stage follows it. */
  const followFrame = (id: string) => {
    frameAt = id;
    const area = panes().liveArea;
    if (area === null) return;
    setState(area === 'a' ? 'active' : 'split', id);
    persist();
  };

  /** Tabs the frame no longer lists (a demo setting hid them) are dropped. */
  const dropUnlisted = (nav: VariantNavMessage) => {
    const ids = nav.items.map((item) => item.id);
    if (ids.length === 0) return;
    const listed = (id: string) => !isLive(id) || ids.includes(id);
    if (!listed(state.active))
      setState({
        active: ids[0] ?? NATIVE_TABS[0]?.id ?? 'board',
        split: null,
      });
    else if (state.split && !listed(state.split)) setState('split', null);
  };

  const onNav = (nav: VariantNavMessage) => {
    const first = runtime.nav === undefined;
    setRuntime('nav', reconcile(nav));
    if (first) flushHeld();
    if (runtime.pending && nav.active === runtime.pending) endSwitch('shown');
    if (intro()) return;
    dropUnlisted(nav);
    const active = nav.active;
    if (
      active &&
      isLive(active) &&
      active !== frameAt &&
      runtime.pending === undefined &&
      held === undefined
    )
      followFrame(active);
  };

  const onFrameReload = () => {
    setRuntime({ nav: undefined, painted: false, ready: false });
    endSwitch('reload');
    held = undefined;
    stopPreload();
    // The frame loads its first address again.
    frameAt = startTab;
    syncFrame();
  };

  // Once the frame is ready, every other module loads its code at idle,
  // one at a time, so a first switch to it is as quick as a later one.
  let cancelIdle: (() => void) | undefined;
  const stopPreload = () => {
    cancelIdle?.();
    cancelIdle = undefined;
  };
  const preloadAll = () => {
    stopPreload();
    const queue = liveIds().filter((id) => id !== frameAt);
    const step = () => {
      const id = queue.shift();
      if (!id) return;
      preloadTab(id);
      cancelIdle = whenIdle(step);
    };
    cancelIdle = whenIdle(step);
  };
  const onFrameReady = () => {
    setRuntime('ready', true);
    preloadAll();
  };

  // --- Introduction ---------------------------------------------------------

  /** Ends the introduction; the arrangement is as it was before. */
  const finishIntro = () => {
    if (!intro()) return;
    setIntro(undefined);
    if (!state.introSeen) {
      setState('introSeen', true);
      persist();
    }
  };
  const advanceIntro = () => {
    const run = intro();
    if (!run) return;
    const next = advanceIntroRun(run);
    if (next) setIntro(next);
    else finishIntro();
  };
  const startIntro = () => {
    setDialog(undefined);
    setRuntime('focus', false);
    setIntro(startIntroRun(liveIds()));
  };
  /**
   * The step whose clock may run: a tab step waits until the frame has
   * drawn and shows the tab, so each module gets its full time on screen.
   */
  const introClock = createMemo(() => {
    const run = intro();
    const step = run?.steps[run.index];
    if (!run || !step) return undefined;
    const shown = runtime.painted || runtime.ready;
    const waiting = !runtime.nav || runtime.pending !== undefined || !shown;
    if (step.kind === 'tab' && waiting) return undefined;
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
    if (id === state.active) return;
    const from = state.active;
    // A native view, or the module the frame shows already, needs no press.
    const instant = !isLive(id) || frameAt === id;
    setState(pickTab(state, id));
    setRuntime('focusedPane', 'a');
    logEntry('demoVariants.wtLogTab', label(id));
    persist();
    if (instant) instantSwitch(id, from);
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
  const openTab = (id: string, options: { split: boolean }) => {
    if (options.split) {
      splitTab(id);
      return;
    }
    const wasIntro = intro() !== undefined;
    const home = id === state.active && isLive(id) && frameAt === id;
    batch(() => {
      finishIntro();
      selectTab(id);
    });
    if (home && !wasIntro) send({ type: VARIANT_VIEW, viewId: id });
  };

  /**
   * Shift: a live tab beside a live one is Macro's own split, inside the
   * frame; any other pair stands beside on the stage. Again on the tab
   * beside, the split closes.
   */
  const splitTab = (id: string) => {
    if (id === state.active) return;
    if (id === state.split) {
      closeSplit();
      return;
    }
    if (isLive(id) && frameTab() !== undefined) {
      finishIntro();
      send({ type: VARIANT_VIEW, viewId: id, split: true });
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
    if (id) openTab(id, { split: false });
  };

  const toggleFocus = () => {
    finishIntro();
    setRuntime('focus', (value) => !value);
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
    if (frameTab() === undefined) openTab(frameAt, { split: false });
    else finishIntro();
    send({ type: VARIANT_COMMAND, command });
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

  const studio = useBrandStudio();
  const uploadedFont = (id: string) =>
    studio.fonts().find((font) => font.id === id);
  /** What the applied kit lends the shell, unless the person turned it off. */
  const brand = createMemo(() =>
    state.settings.followBrand
      ? warmthunderBrand(studio.activeKit(), theme(), uploadedFont)
      : undefined
  );
  /** The applied kit's name, for the settings' switch (followed or not). */
  const brandName = () =>
    warmthunderBrand(studio.activeKit(), 'light')?.appName;
  const assistant = () => warmthunderAssistant(studio.activeKit().id);
  const processSteps = () => shownProcessSteps(demoRouteShown);

  /** Opens `path` in the live tab `tabId`: the tab comes forward with it. */
  const openRoute = (tabId: string, path: string) => {
    routeNext = { tab: tabId, path };
    batch(() => {
      finishIntro();
      selectTab(tabId);
    });
    // The tab was in front already: the route opens in place.
    if (!routeNext) return;
    routeNext = undefined;
    send({ type: VARIANT_ROUTE, path });
  };
  const openProcessStep = (step: WtProcessStep) => {
    setAssistantOpen(false);
    openRoute(step.tabId, step.route);
    notify(
      t('demoVariants.wtToastProcess', {
        name: assistant().name,
        step: t(step.labelKey),
      })
    );
  };

  const showSplit = () => {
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

  /** Escape: the introduction ends, else Focus does. */
  const pressEscape = (): boolean => {
    if (intro()) {
      finishIntro();
      return true;
    }
    if (runtime.focus) {
      setRuntime('focus', false);
      return true;
    }
    return false;
  };

  /** The page keys the frame passes on while it has focus. */
  const onFrameKey = (key: VariantKey) => {
    if (dialog()) return;
    if (key.key === 'tab') openNumber(key.n);
    else if (key.key === 'focus') toggleFocus();
    else pressEscape();
  };

  // --- Outside systems: size, keys, scheme, bridge --------------------------

  onMount(() => {
    const bridge = startVariantBridge(getDemoStore());
    const stopListening = bridge.onApplied(bumpRevision);

    const onResize = () => setRuntime('width', window.innerWidth);
    window.addEventListener('resize', onResize);
    onResize();

    const scheme = matchMedia('(prefers-color-scheme: dark)');
    const onScheme = () => setSystemDark(scheme.matches);
    scheme.addEventListener('change', onScheme);

    const onKeyDown = (event: KeyboardEvent) => {
      if (dialog()) return;
      if (event.key === 'Escape') {
        if (pressEscape()) event.preventDefault();
        return;
      }
      const mod = event.metaKey || event.ctrlKey;
      if (mod && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setDialog('palette');
        return;
      }
      if (mod && event.key.toLowerCase() === 'z' && !isTyping(event.target)) {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
        return;
      }
      if (!event.altKey || mod) return;
      // By key position: Alt+digit types other characters on a Mac.
      if (event.code === 'KeyF') {
        event.preventDefault();
        toggleFocus();
        return;
      }
      const digit = /^Digit([1-9])$/.exec(event.code)?.[1];
      if (!digit) return;
      event.preventDefault();
      openNumber(Number(digit));
    };
    window.addEventListener('keydown', onKeyDown);

    onCleanup(() => {
      stopListening();
      bridge.stop();
      stopPreload();
      endSwitch('gone');
      window.removeEventListener('resize', onResize);
      scheme.removeEventListener('change', onScheme);
      window.removeEventListener('keydown', onKeyDown);
    });
  });

  // --- Derived display -----------------------------------------------------

  const motion = () => MOTIONS[state.settings.motion];
  const rootStyle = () => ({
    ...brandStyle(brand(), state.settings.accent),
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
    });
  const split = () => panes().secondary !== undefined;
  const depth = (area: PaneArea) =>
    paneDepth(area, runtime.focusedPane, split(), state.settings.focusBlur);
  const areaOf = (id: string): PaneArea | undefined => {
    const shown = panes();
    if (shown.primary === id) return 'a';
    if (shown.secondary === id) return 'b';
    return undefined;
  };
  /** Native views stay mounted once shown, so a switch back is instant. */
  const mountedNative = createMemo<string[]>((previous) => {
    const shown = [panes().primary, panes().secondary].filter(
      (id): id is string =>
        id !== undefined && !isLive(id) && !previous.includes(id)
    );
    return shown.length > 0 ? [...previous, ...shown] : previous;
  }, []);
  const frameShown = () => runtime.painted || runtime.ready;
  const posterTab = () => frameTab() ?? frameAt;

  const paneBar = (area: PaneArea, id: string) => (
    <PaneBar
      area={area}
      tab={id}
      route={isLive(id) ? runtime.location || undefined : undefined}
      split={split()}
      focused={runtime.focusedPane === area}
      candidates={area === 'a' ? splitCandidates(id) : []}
      focus={runtime.focus}
      onSplit={setSplit}
      onCloseSplit={closeSplit}
      onToggleFocus={toggleFocus}
      onFocusPane={() => setRuntime('focusedPane', area)}
    />
  );

  return (
    <div
      data-wt-root
      data-theme={theme()}
      data-reduced-motion={state.settings.reducedMotion ? '' : undefined}
      data-demo-trigger-hidden={compact() ? '' : undefined}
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

      <TabRail
        groups={groups()}
        revealed={view().revealed}
        active={view().active}
        split={panes().secondary ?? null}
        spotlight={view().spotlight}
        unread={runtime.nav?.unread ?? {}}
        mode={rail()}
        branded={brand() !== undefined}
        onToggleRail={toggleRail}
        onTab={openTab}
        onPreload={preloadTab}
        onSearch={() => frameCommand('search')}
        onNew={() => frameCommand('create')}
        onPalette={() => setDialog('palette')}
        onSettings={() => setDialog('settings')}
        onHistory={() => setDialog('history')}
        onExit={() => props.onExit()}
        assistant={
          <AssistantChip
            persona={assistant()}
            open={assistantOpen()}
            onToggle={() => setAssistantOpen((open) => !open)}
          />
        }
      />

      <main
        class="wt-stage"
        aria-label={t('demoVariants.wtWorkspace')}
        data-split={split() ? '' : undefined}
        data-wt-active={panes().primary}
      >
        {paneBar('a', panes().primary)}
        <Show when={panes().secondary}>{(id) => paneBar('b', id())}</Show>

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
          <LiveFrame
            name={label(posterTab())}
            route={startRoute}
            phone={startPhone}
            ready={runtime.ready}
            onPainted={() => setRuntime('painted', true)}
            onReady={onFrameReady}
            onReload={onFrameReload}
            onLocation={(path) => setRuntime('location', path)}
            onNav={onNav}
            onKey={onFrameKey}
            connect={(postMessage) => {
              post = postMessage;
            }}
          />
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
                    >
                      <NativeView
                        view={found().id}
                        backend={backend}
                        revision={revision}
                        changed={bumpRevision}
                        notify={notify}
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

        <Show when={intro()} keyed>
          {(run) => (
            <IntroCard
              step={run.steps[run.index] ?? { kind: 'calm' }}
              index={run.index}
              total={run.steps.length}
              onNext={advanceIntro}
              onSkip={finishIntro}
              onShowSplit={showSplit}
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
      </main>

      <Show when={assistantOpen()}>
        <AssistantCard
          persona={assistant()}
          steps={processSteps()}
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
        commands={systemCommands()}
      />
    </div>
  );
}
