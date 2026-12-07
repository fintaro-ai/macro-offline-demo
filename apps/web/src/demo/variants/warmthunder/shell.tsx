/**
 * Warmthunder: a window shell on top of Macro (a UI kit variant, see
 * `../README.md` and `./README.md`).
 *
 * The first space puts the real Macro app into every window (`live-frame`),
 * the second shows the kit's own views over Macro's API (`native-views`);
 * both spaces work on the same data. The shell owns the arrangement only:
 * `state.ts` holds it, `layout.ts` turns it into targets, `history.ts` keeps
 * undo, `commands.ts` matches the command bar.
 */
import { formatLocale, type TranslationKey, t } from '@app/lib/i18n';
import {
  createEffect,
  createMemo,
  createSignal,
  For,
  Match,
  on,
  onCleanup,
  onMount,
  Show,
  Switch,
} from 'solid-js';
import { createStore, produce, reconcile, unwrap } from 'solid-js/store';
import { readFocusMode } from '../../focus/mode';
import { demoRouteShown } from '../../settings/access';
import { getDemoStore } from '../../store/current';
import BrandMark from '../../studio/engine/brand-mark';
import { useBrandStudio } from '../../studio/engine/store';
import { startVariantBridge } from '../frame-env';
import { VARIANT_ROUTE } from '../frame-messages';
import { AssistantCard, AssistantChip, assistantLabel } from './assistant';
import { brandStyle, warmthunderAssistant, warmthunderBrand } from './brand';
import {
  MOTIONS,
  WALLPAPER_IDS,
  WALLPAPERS,
  WINDOWS,
  type WtSettings,
  type WtWallpaperId,
  windowDef,
  windowNumber,
} from './catalog';
import { matchCommands, type WtCommand } from './commands';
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
  frameDepth,
  type IntroRun,
  introDelay,
  introFromFocusMode,
  introView,
  readIntroLink,
  shouldRunIntro,
  startIntroRun,
} from './intro';
import { IntroCard } from './intro-card';
import { Landscape } from './landscape';
import {
  COMPACT_MAX_WIDTH,
  computeLayout,
  constrain,
  frontIds,
  type LayoutEnv,
  type Rect,
  safeBox,
  sceneClipPath,
  shownWindows,
  snapZoneAt,
  splitBox,
  toFraction,
} from './layout';
import { type FramePost, LiveFrame } from './live-frame';
import { NativeView } from './native-views';
import { shownProcessSteps, type WtProcessStep } from './process';
import {
  browserStorage,
  defaultState,
  loadState,
  saveState,
  type WtMode,
  type WtSnap,
  type WtSpace,
  type WtState,
} from './state';
import { WindowFrame } from './window-frame';
import './warmthunder.css';

type Dialog = 'settings' | 'history' | 'palette';

type Moving = {
  id: string;
  kind: 'drag' | 'resize';
  start: { x: number; y: number };
  from: Rect;
  rect: Rect;
  snap: WtSnap | null;
};

type Toast = { id: number; text: string };

const TOAST_MS = 2600;
const CLOCK_MS = 15_000;

/** Live frames kept loaded at once: each is a whole copy of the app. */
function liveFrameLimit(compact: boolean): number {
  return compact ? 1 : 3;
}

function modeLabel(mode: WtMode): string {
  if (mode === 'stage') return t('demoVariants.wtModeStage');
  if (mode === 'duo') return t('demoVariants.wtModeDuo');
  return t('demoVariants.wtModeFree');
}

function spaceName(space: WtSpace): string {
  return space.id === 'macro'
    ? t('demoVariants.wtSpaceMacro')
    : t('demoVariants.wtSpaceBackend');
}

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

export function WarmthunderShell(props: { onExit: () => void }) {
  const storage = browserStorage();
  const link = readIntroLink(location.search, location.hash);
  const initial = loadState(storage);
  // `wt-reveal` and `wt-focus` set the kit's own settings, as a link would.
  if (link.reveal !== undefined) initial.settings.introReveal = link.reveal;
  if (link.focusBlur !== undefined) initial.settings.focusBlur = link.focusBlur;
  if (link.reveal !== undefined || link.focusBlur !== undefined)
    saveState(storage, initial);
  // The demo-wide focus mode turns the matching options on for this load;
  // a `wt-*` parameter above wins over it.
  const demoFocus = introFromFocusMode(readFocusMode());
  if (link.reveal === undefined && demoFocus.reveal !== undefined)
    initial.settings.introReveal = demoFocus.reveal;
  if (link.focusBlur === undefined && demoFocus.focusBlur !== undefined)
    initial.settings.focusBlur = demoFocus.focusBlur;
  const [state, setState] = createStore<WtState>(initial);
  const space = () => state.spaces[state.spaceIndex] ?? state.spaces[0];
  const [intro, setIntro] = createSignal<IntroRun | undefined>(
    shouldRunIntro({
      link,
      introSeen: initial.introSeen,
      automated: navigator.webdriver === true,
    })
      ? startIntroRun(space())
      : undefined
  );
  /** What the desktop shows: the space, or the introduction's view of it. */
  const view = () => {
    const run = intro();
    return run
      ? introView(space(), run.steps, run.index, state.settings.introReveal)
      : space();
  };
  const introStep = () => {
    const run = intro();
    return run?.steps[run.index];
  };

  const [env, setEnv] = createSignal<LayoutEnv>({
    W: 1200,
    H: 800,
    viewportWidth: 1300,
    compact: false,
  });
  const [overview, setOverview] = createSignal(false);
  const [stagePage, setStagePage] = createSignal(0);
  const [moving, setMoving] = createSignal<Moving>();
  const [dialog, setDialog] = createSignal<Dialog>();
  const [toasts, setToasts] = createSignal<Toast[]>([]);
  const [log, setLog] = createSignal<LogEntry[]>([]);
  const [stacks, setStacks] = createSignal(emptyStacks<WtState>());
  const [revision, setRevision] = createSignal(0);
  const [dockWidth, setDockWidth] = createSignal(400);
  const [commandWidth, setCommandWidth] = createSignal(440);
  const [now, setNow] = createSignal(new Date());
  const [systemDark, setSystemDark] = createSignal(prefersDark());
  const [live, setLive] = createStore<{
    /** Frames on the page, loaded or not. */
    started: Record<string, boolean>;
    /** The frame's first view has drawn: its poster goes. */
    painted: Record<string, boolean>;
    ready: Record<string, boolean>;
    location: Record<string, string>;
  }>({ started: {}, painted: {}, ready: {}, location: {} });
  const [command, setCommand] = createSignal('');
  const navigators = new Map<string, (path: string) => void>();
  /** Routes asked of a live window before its frame was ready. */
  const pendingRoutes = new Map<string, string>();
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
    setOverview(false);
    setDialog(undefined);
    setStagePage(0);
    setIntro(startIntroRun(space()));
  };
  // The introduction's clock is the outside system: each step that moves on
  // by itself schedules the next.
  createEffect(
    on(intro, (run) => {
      const delay = introDelay(run?.steps[run.index]);
      if (delay === undefined) return;
      const timer = setTimeout(advanceIntro, delay);
      onCleanup(() => clearTimeout(timer));
    })
  );

  /** Every change of arrangement: undoable, logged and saved. */
  const change = (
    title: TranslationKey,
    detail: string,
    mutate: (draft: WtState) => void
  ) => {
    // Arranging anything takes over from the introduction.
    finishIntro();
    setStacks(recordChange(stacks(), snapshot()));
    setState(produce(mutate));
    setLog(appendLog(log(), { title: t(title), detail, at: new Date() }));
    persist();
  };

  const restore = (next: WtState) => {
    // Undo moves windows; it never brings a finished introduction back.
    setState(reconcile({ ...next, introSeen: state.introSeen }));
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

  // --- Layout --------------------------------------------------------------

  const layout = createMemo(() =>
    computeLayout({
      env: env(),
      space: view(),
      overview: overview(),
      gap: state.settings.gap,
      stageLabels: state.settings.stageLabels,
      stagePage: stagePage(),
    })
  );
  const activeWindow = () =>
    space().windows.find((win) => win.id === space().active);
  // Read from the view, so a replayed introduction over a maximized or free
  // space looks like a fresh one.
  const maximized = () =>
    view().view === 'max' && !overview() && !view().desktop;
  const showsDesktop = () =>
    !intro() &&
    !overview() &&
    (space().desktop || shownWindows(space()).length === 0);

  /**
   * Live windows to keep loaded, most recently in front first: a live
   * window joins once it is shown in full and stays while the limit allows,
   * so a window put on the stage keeps its place in the app.
   */
  const layerIds = createMemo<string[]>(
    (previous) => windowLayerIds(previous, state.spaces),
    []
  );
  const livePool = createMemo<string[]>((previous) => {
    const limit = liveFrameLimit(env().compact);
    const inSpace = new Set(space().windows.map((win) => win.id));
    const visible = frontIds(layout().targets, view().active).filter(
      (id) => windowDef(id)?.kind === 'live'
    );
    const kept = previous.filter(
      (id) =>
        inSpace.has(id) &&
        !space().windows.find((win) => win.id === id)?.closed &&
        !visible.includes(id)
    );
    return [...visible, ...kept].slice(0, limit);
  }, []);
  /**
   * Only one frame loads at a time: the first pooled one not yet ready, and
   * only while no other frame is still loading. A window both spaces show
   * keeps its frame across a switch, loaded or not, so it can still be
   * loading when the other space's front window wants to start.
   */
  const mayStart = (id: string) => {
    if (live.ready[id]) return true;
    const loading = livePool().some(
      (other) => other !== id && live.started[other] && !live.ready[other]
    );
    if (loading) return false;
    const waiting = livePool().filter((other) => !live.ready[other]);
    return waiting[0] === id;
  };

  // --- Actions -------------------------------------------------------------

  const nameOf = (id: string) => {
    const def = windowDef(id);
    return def ? t(def.nameKey) : id;
  };

  const focus = (id: string) => {
    const win = space().windows.find((entry) => entry.id === id);
    if (!win) return;
    finishIntro();
    const goHome = live.ready[id] ? navigators.get(id) : undefined;
    const wasActive =
      space().active === id &&
      !win.closed &&
      !win.minimized &&
      !space().desktop &&
      !overview();
    setOverview(false);
    if (wasActive) {
      // A second click on an active live window takes it home.
      const route = windowDef(id)?.route;
      if (goHome && route) goHome(route);
      return;
    }
    const reopened = win.closed;
    change('demoVariants.wtLogFocus', nameOf(id), (draft) => {
      const target = draft.spaces[draft.spaceIndex];
      if (!target) return;
      target.active = id;
      target.desktop = false;
      const entry = target.windows.find((item) => item.id === id);
      if (entry) {
        entry.closed = false;
        entry.minimized = false;
      }
    });
    if (reopened)
      notify(t('demoVariants.wtToastReopened', { name: nameOf(id) }));
  };

  const nextShown = (draft: WtSpace, exclude: string) =>
    draft.windows.find(
      (win) => win.id !== exclude && !win.closed && !win.minimized
    )?.id;

  const closeWindow = (id: string) => {
    change('demoVariants.wtLogClose', nameOf(id), (draft) => {
      const target = draft.spaces[draft.spaceIndex];
      const entry = target?.windows.find((item) => item.id === id);
      if (!target || !entry) return;
      entry.closed = true;
      entry.snap = null;
      if (target.active === id) target.active = nextShown(target, id) ?? id;
      if (target.view === 'max') target.view = 'normal';
    });
    notify(t('demoVariants.wtToastClosed', { name: nameOf(id) }));
  };

  const minimize = (id: string) => {
    change('demoVariants.wtLogMinimize', nameOf(id), (draft) => {
      const target = draft.spaces[draft.spaceIndex];
      const entry = target?.windows.find((item) => item.id === id);
      if (!target || !entry) return;
      entry.minimized = true;
      if (target.active === id) target.active = nextShown(target, id) ?? id;
      if (target.view === 'max') target.view = 'normal';
    });
  };

  const toggleMax = (id?: string) => {
    const wasMax = maximized();
    change(
      wasMax ? 'demoVariants.wtLogRestore' : 'demoVariants.wtLogMaximize',
      nameOf(id ?? space().active),
      (draft) => {
        const target = draft.spaces[draft.spaceIndex];
        if (!target) return;
        if (id) target.active = id;
        target.view = wasMax ? 'normal' : 'max';
        target.desktop = false;
      }
    );
    setOverview(false);
  };

  const setMode = (mode: WtMode) => {
    if (space().mode === mode && space().view === 'normal') {
      // The introduction shows its own arrangement: picking the saved one
      // ends it, so the click still shows what it names.
      finishIntro();
      return;
    }
    change('demoVariants.wtLogLayout', modeLabel(mode), (draft) => {
      const target = draft.spaces[draft.spaceIndex];
      if (!target) return;
      target.mode = mode;
      target.view = 'normal';
      target.desktop = false;
    });
    setOverview(false);
    setStagePage(0);
    notify(t('demoVariants.wtToastMode', { mode: modeLabel(mode) }));
  };

  const next = () => {
    const shown = shownWindows(space());
    if (shown.length === 0) return;
    const index = shown.findIndex((win) => win.id === space().active);
    const following = shown[(index + 1) % shown.length];
    if (following) focus(following.id);
  };

  const toggleOverview = () => {
    finishIntro();
    setOverview((value) => !value);
  };
  const openOverview = () => {
    finishIntro();
    setOverview(true);
  };

  const toggleFocusBlur = () => {
    const on = !state.settings.focusBlur;
    updateSettings({ focusBlur: on });
    notify(
      on ? t('demoVariants.wtToastFocusOn') : t('demoVariants.wtToastFocusOff')
    );
  };

  const toggleDesktop = () => {
    setOverview(false);
    change('demoVariants.wtLogDesktop', '', (draft) => {
      const target = draft.spaces[draft.spaceIndex];
      if (target) target.desktop = !target.desktop;
    });
  };

  const setWallpaper = (id: WtWallpaperId) => {
    change(
      'demoVariants.wtLogWallpaper',
      t(WALLPAPERS[id].nameKey),
      (draft) => {
        const target = draft.spaces[draft.spaceIndex];
        if (target) target.wallpaper = id;
      }
    );
  };
  const nextWallpaper = () => {
    const index = WALLPAPER_IDS.indexOf(space().wallpaper);
    const id = WALLPAPER_IDS[(index + 1) % WALLPAPER_IDS.length] ?? 'alpine';
    setWallpaper(id);
    notify(
      t('demoVariants.wtToastWallpaper', { name: t(WALLPAPERS[id].nameKey) })
    );
  };

  const setSpace = (index: number) => {
    if (index === state.spaceIndex) return;
    const target = state.spaces[index];
    if (!target) return;
    change('demoVariants.wtLogSpace', spaceName(target), (draft) => {
      draft.spaceIndex = index;
    });
    setOverview(false);
    setStagePage(0);
    notify(t('demoVariants.wtToastSpace', { name: spaceName(target) }));
  };

  const updateSettings = (patch: Partial<WtSettings>) => {
    change('demoVariants.wtLogSettings', '', (draft) => {
      Object.assign(draft.settings, patch);
    });
  };

  const reset = () => {
    change('demoVariants.wtLogReset', '', (draft) => {
      // A reset puts the windows back; the introduction stays seen (Settings
      // shows it again on request).
      Object.assign(draft, { ...defaultState(), introSeen: draft.introSeen });
    });
    setOverview(false);
    notify(t('demoVariants.wtToastReset'));
  };

  const theme = () =>
    state.settings.theme === 'auto'
      ? systemDark()
        ? 'dark'
        : 'light'
      : state.settings.theme;
  const toggleTheme = () =>
    updateSettings({ theme: theme() === 'dark' ? 'light' : 'dark' });

  // --- Brand and assistant -------------------------------------------------

  const studio = useBrandStudio();
  const uploadedFont = (id: string) =>
    studio.fonts().find((font) => font.id === id);
  /** What the applied kit lends the desktop, unless the person turned it off. */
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

  /**
   * Opens `route` in the live window `windowId`: its space comes forward,
   * the window takes the front, and the frame follows the route at once or,
   * still loading, as soon as it is ready.
   */
  const openRoute = (windowId: string, route: string) => {
    const holds = (index: number) =>
      state.spaces[index]?.windows.some((win) => win.id === windowId) === true;
    const index = holds(state.spaceIndex)
      ? state.spaceIndex
      : state.spaces.findIndex((_, other) => holds(other));
    if (index < 0) return;
    setSpace(index);
    focus(windowId);
    const open = live.ready[windowId] ? navigators.get(windowId) : undefined;
    if (open) open(route);
    else pendingRoutes.set(windowId, route);
  };
  const openProcessStep = (step: WtProcessStep) => {
    setAssistantOpen(false);
    openRoute(step.windowId, step.route);
    notify(
      t('demoVariants.wtToastProcess', {
        name: assistant().name,
        step: t(step.labelKey),
      })
    );
  };

  // --- Dragging and resizing (free mode) -----------------------------------

  const startMove = (id: string, kind: Moving['kind'], event: PointerEvent) => {
    if (view().mode !== 'free' || maximized() || overview()) return;
    if (event.button !== 0) return;
    const target = layout().targets.get(id);
    if (!target || (target.type !== 'active' && target.type !== 'free')) return;
    event.preventDefault();
    const element = event.currentTarget as HTMLElement;
    element.setPointerCapture(event.pointerId);
    const from = { x: target.x, y: target.y, w: target.w, h: target.h };
    setMoving({
      id,
      kind,
      start: { x: event.clientX, y: event.clientY },
      from,
      rect: from,
      snap: null,
    });
    const onMove = (move: PointerEvent) => {
      const current = moving();
      if (!current) return;
      const dx = move.clientX - current.start.x;
      const dy = move.clientY - current.start.y;
      const rect =
        current.kind === 'drag'
          ? { ...current.from, x: current.from.x + dx, y: current.from.y + dy }
          : {
              ...current.from,
              w: Math.max(240, current.from.w + dx),
              h: Math.max(150, current.from.h + dy),
            };
      const workspace = element.closest('.wt-workspace');
      const left = workspace?.getBoundingClientRect().left ?? 0;
      const snap =
        current.kind === 'drag' ? snapZoneAt(env(), move.clientX - left) : null;
      setMoving({ ...current, rect, snap });
    };
    const onUp = () => {
      element.removeEventListener('pointermove', onMove);
      element.removeEventListener('pointerup', onUp);
      element.removeEventListener('pointercancel', onUp);
      const done = moving();
      setMoving(undefined);
      if (!done) return;
      const moved =
        Math.abs(done.rect.x - done.from.x) +
          Math.abs(done.rect.y - done.from.y) +
          Math.abs(done.rect.w - done.from.w) +
          Math.abs(done.rect.h - done.from.h) >
        3;
      if (!moved) return;
      const title =
        done.snap !== null
          ? 'demoVariants.wtLogSnap'
          : done.kind === 'drag'
            ? 'demoVariants.wtLogMove'
            : 'demoVariants.wtLogResize';
      const fraction = toFraction(env(), constrain(env(), done.rect));
      const breakpoint = env().compact ? 'compact' : 'wide';
      change(title, nameOf(id), (draft) => {
        const target = draft.spaces[draft.spaceIndex];
        const entry = target?.windows.find((item) => item.id === id);
        if (!target || !entry) return;
        target.active = id;
        entry.snap = done.snap;
        if (!done.snap) entry.geo[breakpoint] = fraction;
      });
    };
    element.addEventListener('pointermove', onMove);
    element.addEventListener('pointerup', onUp);
    element.addEventListener('pointercancel', onUp);
  };

  const snapPreview = () => {
    const current = moving();
    if (!current?.snap) return undefined;
    return splitBox(current.snap, safeBox(env()), state.settings.gap);
  };

  // --- Commands ------------------------------------------------------------

  const windowCommands = (): WtCommand[] =>
    space().windows.flatMap((win) => {
      const def = windowDef(win.id);
      if (!def) return [];
      return [
        {
          id: `open-${def.id}`,
          icon: def.icon,
          label: () => t(def.nameKey),
          hint: () => t(def.moodKey),
          keywords: [def.id, def.route ?? def.view ?? ''],
          shortcut: `Alt ${windowNumber(def.id)}`,
          run: () => focus(def.id),
        },
      ];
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
      id: 'overview',
      icon: 'grid',
      label: () => t('demoVariants.wtCmdOverview'),
      keywords: ['overview', 'übersicht', 'alle', 'all', 'expose'],
      shortcut: 'Alt O',
      run: openOverview,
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
      // Not "focus": that word belongs to the Focus layout.
      keywords: ['blur', 'unschärfe', 'tiefe', 'depth', 'weich', 'soft'],
      run: toggleFocusBlur,
    },
    {
      id: 'desktop',
      icon: 'brand',
      label: () => t('demoVariants.wtCmdDesktop'),
      keywords: ['desktop', 'schreibtisch', 'hide', 'ausblenden'],
      shortcut: 'Alt D',
      run: toggleDesktop,
    },
    {
      id: 'stage',
      icon: 'window',
      label: () => t('demoVariants.wtCmdStage'),
      keywords: ['focus', 'fokus', 'stage', 'bühne'],
      run: () => setMode('stage'),
    },
    {
      id: 'duo',
      icon: 'split',
      label: () => t('demoVariants.wtCmdDuo'),
      keywords: ['duo', 'split', 'nebeneinander', 'side by side', 'zwei'],
      run: () => setMode('duo'),
    },
    {
      id: 'free',
      icon: 'layers',
      label: () => t('demoVariants.wtCmdFree'),
      keywords: ['free', 'frei', 'float', 'schweben'],
      run: () => setMode('free'),
    },
    {
      id: 'maximize',
      icon: 'expand',
      label: () => t('demoVariants.wtCmdMaximize'),
      keywords: ['maximize', 'maximieren', 'vollbild', 'groß', 'big'],
      run: () => toggleMax(),
    },
    {
      id: 'next',
      icon: 'chevron',
      label: () => t('demoVariants.wtCmdNext'),
      keywords: ['next', 'weiter', 'wechseln', 'switch'],
      run: next,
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
    ...state.spaces.map(
      (entry, index): WtCommand => ({
        id: `space-${entry.id}`,
        icon: 'layers',
        label: () => t('demoVariants.wtCmdSpace', { name: spaceName(entry) }),
        keywords: ['space', 'raum', entry.id, 'backend', 'live'],
        run: () => setSpace(index),
      })
    ),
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

  const runCommand = (event: SubmitEvent) => {
    event.preventDefault();
    const query = command().trim();
    if (!query) {
      setDialog('palette');
      return;
    }
    const [best] = matchCommands(
      [...windowCommands(), ...systemCommands()],
      query
    );
    if (!best) {
      notify(t('demoVariants.wtToastNoMatch', { query }));
      return;
    }
    setCommand('');
    best.run();
  };

  // --- Outside systems: size, keys, clock, bridge --------------------------

  let workspace: HTMLElement | undefined;
  let dock: HTMLElement | undefined;
  let commandBar: HTMLDivElement | undefined;

  onMount(() => {
    const bridge = startVariantBridge(getDemoStore());
    const stopListening = bridge.onApplied(bumpRevision);

    const measure = () => {
      if (!workspace) return;
      setEnv({
        W: workspace.clientWidth,
        H: workspace.clientHeight,
        viewportWidth: window.innerWidth,
        compact: window.innerWidth <= COMPACT_MAX_WIDTH,
      });
      if (dock) setDockWidth(dock.offsetWidth);
      if (commandBar) setCommandWidth(commandBar.offsetWidth);
    };
    const observer = new ResizeObserver(measure);
    for (const element of [workspace, dock, commandBar]) {
      if (element) observer.observe(element);
    }
    measure();

    const clock = setInterval(() => setNow(new Date()), CLOCK_MS);
    const scheme = matchMedia('(prefers-color-scheme: dark)');
    const onScheme = () => setSystemDark(scheme.matches);
    scheme.addEventListener('change', onScheme);

    const onKeyDown = (event: KeyboardEvent) => {
      if (dialog()) return;
      if (event.key === 'Escape' && intro()) {
        event.preventDefault();
        finishIntro();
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
      if (event.altKey && !mod) {
        if (event.code === 'KeyO') {
          event.preventDefault();
          toggleOverview();
          return;
        }
        if (event.code === 'KeyD') {
          event.preventDefault();
          toggleDesktop();
          return;
        }
        const digit = /^Digit([1-8])$/.exec(event.code)?.[1];
        const id = digit
          ? space().windows.find(
              (win) => windowNumber(win.id) === Number(digit)
            )?.id
          : undefined;
        if (id) {
          event.preventDefault();
          focus(id);
        }
        return;
      }
      if (event.key === 'Escape' && overview()) {
        event.preventDefault();
        setOverview(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);

    onCleanup(() => {
      stopListening();
      bridge.stop();
      observer.disconnect();
      clearInterval(clock);
      scheme.removeEventListener('change', onScheme);
      window.removeEventListener('keydown', onKeyDown);
    });
  });

  // --- Derived display -----------------------------------------------------

  const motion = () => MOTIONS[state.settings.motion];
  const rootStyle = () => ({
    ...brandStyle(brand(), state.settings.accent),
    '--radius': `${state.settings.radius}px`,
    '--blur': `${state.settings.wallpaperBlur}px`,
    '--motion': `${motion().duration}ms`,
    '--spring': `cubic-bezier(.19, ${1 + motion().elasticity / 100}, .25, 1)`,
  });
  const clockText = () =>
    new Intl.DateTimeFormat(formatLocale(), {
      hour: '2-digit',
      minute: '2-digit',
    }).format(now());
  const statusText = () => {
    if (maximized())
      return t('demoVariants.wtStatusMax', { name: nameOf(space().active) });
    if (space().mode === 'duo') return t('demoVariants.wtStatusDuo');
    if (space().mode === 'free') return t('demoVariants.wtStatusFree');
    return t('demoVariants.wtStatusStage');
  };
  const activeSize = () => {
    const target = layout().targets.get(space().active);
    return target && target.type !== 'hidden'
      ? `${Math.round(target.w)} × ${Math.round(target.h)}`
      : '';
  };
  const otherSpace = () => (state.spaceIndex === 0 ? 1 : 0);

  return (
    <div
      data-wt-root
      data-theme={theme()}
      data-reduced-motion={state.settings.reducedMotion ? '' : undefined}
      data-demo-trigger-hidden={env().compact ? '' : undefined}
      style={rootStyle()}
    >
      <nav class="wt-rail" aria-label={t('demoVariants.wtRail')}>
        <button
          type="button"
          class="wt-brand"
          aria-label={t('demoVariants.wtShowDesktop')}
          title={t('demoVariants.wtShowDesktop')}
          aria-pressed={space().desktop}
          onClick={toggleDesktop}
        >
          <Show when={brand()} fallback={<Icon name="brand" />}>
            <BrandMark class="wt-brand-mark" aria-hidden="true" />
          </Show>
        </button>
        <div class="wt-mobile-wordmark">
          warm<span>thunder</span>
        </div>
        <div class="wt-rail-group wt-rail-top">
          <button
            type="button"
            class="wt-icon-button"
            aria-label={t('demoVariants.wtOverview')}
            title={t('demoVariants.wtOverview')}
            aria-pressed={overview()}
            onClick={toggleOverview}
          >
            <Icon name="grid" />
          </button>
        </div>
        <div
          class="wt-spaces"
          role="group"
          aria-label={t('demoVariants.wtSpaces')}
        >
          <For each={state.spaces}>
            {(entry, index) => (
              <button
                type="button"
                class="wt-orb"
                style={{ '--orb': WALLPAPERS[entry.wallpaper].orb }}
                aria-current={index() === state.spaceIndex}
                aria-label={spaceName(entry)}
                title={`${spaceName(entry)} · ${
                  entry.id === 'macro'
                    ? t('demoVariants.wtSpaceMacroHint')
                    : t('demoVariants.wtSpaceBackendHint')
                }`}
                data-wt-space={entry.id}
                onClick={() => setSpace(index())}
              />
            )}
          </For>
        </div>
        <div class="wt-rail-group wt-rail-bottom">
          <button
            type="button"
            class="wt-icon-button"
            aria-label={t('demoVariants.wtOverview')}
            title={t('demoVariants.wtOverview')}
            onClick={toggleOverview}
            style={{ display: env().compact ? undefined : 'none' }}
          >
            <Icon name="grid" />
          </button>
          <button
            type="button"
            class="wt-icon-button"
            aria-label={t('demoVariants.wtSettings')}
            title={t('demoVariants.wtSettings')}
            onClick={() => setDialog('settings')}
          >
            <Icon name="settings" />
          </button>
          <button
            type="button"
            class="wt-icon-button"
            data-desktop-only
            aria-label={t('demoVariants.wtHistory')}
            title={t('demoVariants.wtHistory')}
            onClick={() => setDialog('history')}
          >
            <Icon name="history" />
          </button>
          <div class="wt-rail-rule" />
          <button
            type="button"
            class="wt-icon-button"
            data-wt-exit
            aria-label={t('demoVariants.wtExit')}
            title={t('demoVariants.wtExit')}
            onClick={() => props.onExit()}
          >
            <Icon name="exit" />
          </button>
        </div>
      </nav>

      <main
        ref={workspace}
        class="wt-workspace"
        aria-label={t('demoVariants.wtWorkspace')}
        data-intro={introStep()?.kind}
        data-overview={overview() ? '' : undefined}
        data-max={maximized() ? '' : undefined}
        data-free={
          view().mode === 'free' && !overview() && !maximized() ? '' : undefined
        }
      >
        <div
          class="wt-scene"
          style={{
            'clip-path': sceneClipPath(env(), dockWidth(), commandWidth()),
          }}
        >
          <div class="wt-wallpaper">
            <Landscape wallpaper={space().wallpaper} />
          </div>
          <div class="wt-shade" />
          <div class="wt-vignette" />
        </div>
        <div class="wt-wordmark">
          warm<span>thunder</span>
        </div>
        <div class="wt-meta">
          <Show when={brand()}>
            {(applied) => (
              <>
                <span class="wt-meta-brand" data-wt-brand={applied().kitId}>
                  {applied().appName}
                </span>
                <span class="wt-meta-divider" />
              </>
            )}
          </Show>
          <span class="wt-meta-dot" />
          <span>{spaceName(space())}</span>
          <span class="wt-meta-divider" />
          <span class="wt-meta-local">{t('demoVariants.wtMetaLocal')}</span>
          <time>{clockText()}</time>
        </div>

        <nav
          ref={dock}
          class="wt-dock"
          aria-label={t('demoVariants.wtDock')}
          data-magnify={state.settings.dockMagnify ? '' : undefined}
        >
          <For each={space().windows}>
            {(win) => {
              const def = windowDef(win.id);
              // The dock follows what the desktop shows, so it builds up with
              // the introduction too.
              const shown = () =>
                view().windows.find((entry) => entry.id === win.id) ?? win;
              const dockState = () => {
                if (shown().closed) return 'closed';
                if (shown().minimized) return 'minimized';
                return view().active === win.id ? 'active' : 'open';
              };
              return (
                <Show when={def}>
                  {(found) => (
                    <button
                      type="button"
                      class="wt-dock-item"
                      data-state={dockState()}
                      data-wt-dock={win.id}
                      aria-label={t(found().nameKey)}
                      title={`${t(found().nameKey)} · Alt ${windowNumber(win.id)}`}
                      aria-current={dockState() === 'active'}
                      onClick={() => focus(win.id)}
                    >
                      <span
                        class="wt-dock-color"
                        style={{ '--swatch': found().color }}
                      >
                        <Icon name={found().icon} />
                      </span>
                    </button>
                  )}
                </Show>
              );
            }}
          </For>
          <span class="wt-dock-rule" />
          <button
            type="button"
            class="wt-dock-item"
            data-state="system"
            aria-label={t('demoVariants.wtPaletteOpen')}
            title={`${t('demoVariants.wtPaletteOpen')} · ⌘K`}
            onClick={() => setDialog('palette')}
          >
            <Icon name="search" />
          </button>
        </nav>

        <div class="wt-stage-heading">
          <span>{t('demoVariants.wtStage')}</span>
          <span class="wt-stage-count">
            {String(layout().stageCount).padStart(2, '0')}
          </span>
        </div>

        <div class="wt-captions">
          <For each={[...layout().captions.entries()]}>
            {([id, caption]) => (
              <button
                type="button"
                class="wt-caption"
                style={{
                  '--swatch': windowDef(id)?.color,
                  transform: `translate3d(${caption.x}px, ${caption.y}px, 0)`,
                  width: `${caption.w}px`,
                }}
                aria-label={t('demoVariants.wtWindowStaged', {
                  name: nameOf(id),
                })}
                onClick={() => focus(id)}
              >
                <span class="wt-caption-color" />
                <span>{nameOf(id)}</span>
                <span class="wt-caption-number">{windowNumber(id)}</span>
              </button>
            )}
          </For>
        </div>

        <Show when={layout().pages > 1 && !overview()}>
          <div class="wt-stage-nav">
            <button
              type="button"
              aria-label={t('demoVariants.wtStagePrev')}
              disabled={layout().page === 0}
              onClick={() => setStagePage(Math.max(0, layout().page - 1))}
            >
              <Icon name="left" />
            </button>
            <button
              type="button"
              aria-label={t('demoVariants.wtStageNext')}
              disabled={layout().page >= layout().pages - 1}
              onClick={() => setStagePage(layout().page + 1)}
            >
              <Icon name="chevron" />
            </button>
          </div>
        </Show>

        <div class="wt-window-layer">
          <For each={layerIds()}>
            {(id) => {
              const def = windowDef(id);
              const target = () => layout().targets.get(id);
              const pooled = () => livePool().includes(id);
              const mounted = createMemo<boolean>(
                (was) => pooled() && (was || mayStart(id)),
                false
              );
              // A fixed slot per window: the layer's own children never
              // change, so showing one window never moves another's frame.
              return (
                <div class="wt-window-slot">
                  <Show when={def && target()}>
                    <WindowFrame
                      def={def ?? WINDOW_FALLBACK}
                      target={target() ?? HIDDEN_TARGET}
                      moving={moving()?.id === id ? moving()?.rect : undefined}
                      mode={view().mode}
                      depth={frameDepth(
                        target()?.type ?? 'hidden',
                        overview(),
                        state.settings.focusBlur
                      )}
                      maximized={maximized() && view().active === id}
                      location={live.location[id]}
                      onFocus={() => {
                        if (space().active !== id || overview()) focus(id);
                      }}
                      onClose={() => closeWindow(id)}
                      onMinimize={() => minimize(id)}
                      onToggleMax={() => toggleMax(id)}
                      onDragStart={(event) => startMove(id, 'drag', event)}
                      onResizeStart={(event) => startMove(id, 'resize', event)}
                    >
                      <Switch>
                        <Match when={def?.kind === 'live' && def}>
                          {(liveDef) => (
                            <>
                              <div
                                class="wt-poster"
                                style={{
                                  opacity:
                                    live.painted[id] || live.ready[id] ? 0 : 1,
                                }}
                              >
                                <div class="wt-poster-inner">
                                  <Icon name={liveDef().icon} />
                                  {/* A window beyond the live-frame limit
                                      waits for a click instead of claiming
                                      to open forever. */}
                                  <span>
                                    {pooled()
                                      ? t('demoVariants.wtWindowOpening', {
                                          name: t(liveDef().nameKey),
                                        })
                                      : t('demoVariants.wtWindowResting', {
                                          name: t(liveDef().nameKey),
                                        })}
                                  </span>
                                </div>
                              </div>
                              <Show when={mounted()}>
                                <LiveSlot
                                  id={id}
                                  name={t(liveDef().nameKey)}
                                  route={liveDef().route ?? '/home'}
                                  phone={env().compact}
                                  ready={live.ready[id] === true}
                                  onReady={() => {
                                    setLive('ready', id, true);
                                    const pending = pendingRoutes.get(id);
                                    if (!pending) return;
                                    pendingRoutes.delete(id);
                                    navigators.get(id)?.(pending);
                                  }}
                                  onPainted={() => setLive('painted', id, true)}
                                  onReload={() => {
                                    setLive('painted', id, false);
                                    setLive('ready', id, false);
                                  }}
                                  onStart={() => setLive('started', id, true)}
                                  onGone={() => {
                                    setLive('started', id, false);
                                    setLive('painted', id, false);
                                    setLive('ready', id, false);
                                    setLive('location', id, '');
                                    navigators.delete(id);
                                  }}
                                  onLocation={(path) =>
                                    setLive('location', id, path)
                                  }
                                  connect={(post) =>
                                    navigators.set(id, (path) =>
                                      post({ type: VARIANT_ROUTE, path })
                                    )
                                  }
                                />
                              </Show>
                            </>
                          )}
                        </Match>
                        <Match when={def?.kind === 'native' && def?.view}>
                          {(view) => (
                            <NativeView
                              view={view()}
                              backend={backend}
                              revision={revision}
                              changed={bumpRevision}
                              notify={notify}
                            />
                          )}
                        </Match>
                      </Switch>
                    </WindowFrame>
                  </Show>
                </div>
              );
            }}
          </For>
        </div>

        <Show when={snapPreview()}>
          {(rect) => (
            <div
              class="wt-snap-preview"
              style={{
                left: `${rect().x}px`,
                top: `${rect().y}px`,
                width: `${rect().w}px`,
                height: `${rect().h}px`,
              }}
            />
          )}
        </Show>

        <Show when={overview()}>
          <div class="wt-overview-heading">
            <h1>{t('demoVariants.wtOverviewTitle')}</h1>
            <p>{t('demoVariants.wtOverviewBody')}</p>
          </div>
          <button
            type="button"
            class="wt-button wt-overview-exit"
            onClick={() => setOverview(false)}
          >
            {t('demoVariants.wtOverviewExit')} <kbd>esc</kbd>
          </button>
        </Show>

        <Show when={showsDesktop()}>
          <div class="wt-desktop-message">
            <p>{t('demoVariants.wtDesktopKicker')}</p>
            <h1>
              {t('demoVariants.wtDesktopTitleTop')}
              <br />
              {t('demoVariants.wtDesktopTitleBottom')}
            </h1>
            <button
              type="button"
              class="wt-button"
              onClick={() => {
                if (space().desktop) toggleDesktop();
                else focus(space().windows[0]?.id ?? '');
              }}
            >
              <Icon name="window" />
              {t('demoVariants.wtDesktopRestore')}
            </button>
          </div>
        </Show>

        <Show when={intro()} keyed>
          {(run) => (
            <IntroCard
              step={run.steps[run.index] ?? { kind: 'calm' }}
              index={run.index}
              total={run.steps.length}
              space={space().id}
              onNext={advanceIntro}
              onSkip={finishIntro}
              onOtherSpace={() => {
                finishIntro();
                setSpace(otherSpace());
              }}
            />
          )}
        </Show>

        <aside class="wt-panel" aria-label={t('demoVariants.wtArrangement')}>
          <div class="wt-info-card">
            <div class="wt-info-glyph">
              <Icon name="layers" />
            </div>
            <h2>{t('demoVariants.wtInfoTitle')}</h2>
            <p>
              {space().id === 'macro'
                ? t('demoVariants.wtInfoBodyMacro')
                : t('demoVariants.wtInfoBodyBackend')}
            </p>
            <button
              type="button"
              class="wt-info-switch"
              onClick={() => setSpace(otherSpace())}
            >
              <Icon name="arrow" />
              {space().id === 'macro'
                ? t('demoVariants.wtInfoSwitchBackend')
                : t('demoVariants.wtInfoSwitchMacro')}
            </button>
          </div>
          <div class="wt-panel-between">
            <Icon name="shield" />
            {t('demoVariants.wtPanelBetween')}
          </div>
          <div class="wt-stage-card">
            <div class="wt-eyebrow">
              {t('demoVariants.wtStageCard')}
              <span class="wt-ready">
                <i class="wt-dot" /> {t('demoVariants.wtReady')}
              </span>
            </div>
            <div
              class="wt-segment"
              role="group"
              aria-label={t('demoVariants.wtArrangement')}
            >
              <For each={['stage', 'duo', 'free'] as const}>
                {(mode) => (
                  <button
                    type="button"
                    aria-pressed={view().mode === mode && !maximized()}
                    onClick={() => setMode(mode)}
                  >
                    {modeLabel(mode)}
                  </button>
                )}
              </For>
            </div>
            <button type="button" class="wt-stage-action" onClick={next}>
              <span class="wt-action-icon">
                <Icon name="window" />
              </span>
              {t('demoVariants.wtActionNext')}
              <Icon name="chevron" />
            </button>
            <button
              type="button"
              class="wt-stage-action"
              onClick={openOverview}
            >
              <span class="wt-action-icon">
                <Icon name="grid" />
              </span>
              {t('demoVariants.wtActionOverview')}
              <Icon name="chevron" />
            </button>
            <button
              type="button"
              class="wt-stage-action"
              onClick={() => toggleMax()}
            >
              <span class="wt-action-icon">
                <Icon name={maximized() ? 'contract' : 'expand'} />
              </span>
              {maximized()
                ? t('demoVariants.wtActionRestore')
                : t('demoVariants.wtActionMaximize')}
              <Icon name="chevron" />
            </button>
            <button
              type="button"
              class="wt-stage-action"
              onClick={nextWallpaper}
            >
              <span class="wt-action-icon">
                <Icon name="sun" />
              </span>
              {t('demoVariants.wtActionWallpaper')}
              <Icon name="chevron" />
            </button>
            <div class="wt-inspector">
              <span
                class="wt-caption-color"
                style={{ '--swatch': windowDef(space().active)?.color }}
              />
              <span>{activeWindow() ? nameOf(space().active) : ''}</span>
              <span class="wt-inspector-size">{activeSize()}</span>
            </div>
          </div>
        </aside>

        <button
          type="button"
          class="wt-status"
          onClick={() => setDialog('palette')}
        >
          <span class="wt-status-dot" />
          <span data-wt-status>{statusText()}</span>
          <span class="wt-status-sep" />
          <small>{t('demoVariants.wtStatusHint')}</small>
          <Icon name="chevron" />
        </button>

        <div ref={commandBar} class="wt-command">
          <form class="wt-command-form" onSubmit={runCommand}>
            <AssistantChip
              persona={assistant()}
              open={assistantOpen()}
              onToggle={() => setAssistantOpen((open) => !open)}
            />
            <input
              autocomplete="off"
              spellcheck={false}
              aria-label={t('demoVariants.wtCommandLabel')}
              placeholder={t('demoVariants.wtCommandPlaceholder')}
              value={command()}
              onInput={(event) => setCommand(event.currentTarget.value)}
            />
            <button
              type="button"
              class="wt-command-key"
              aria-label={t('demoVariants.wtPaletteOpen')}
              onClick={() => setDialog('palette')}
            >
              ⌘ K
            </button>
            <button
              type="submit"
              class="wt-command-go"
              aria-label={t('demoVariants.wtCommandRun')}
            >
              <Icon name="arrow" />
            </button>
          </form>
        </div>

        <button
          type="button"
          class="wt-history-button"
          onClick={() => setDialog('history')}
        >
          <Icon name="history" />
          {t('demoVariants.wtHistory')}
        </button>
        <div class="wt-caption-foot">
          {t('demoVariants.wtCaption')}
          <span>/</span>
          {t('demoVariants.wtCaptionTail')}
        </div>
        <div class="wt-mobile-info">
          {t('demoVariants.wtStageInfo', {
            count: shownWindows(space()).length,
            space: spaceName(space()),
          })}
        </div>

        <Show when={assistantOpen()}>
          <AssistantCard
            persona={assistant()}
            steps={processSteps()}
            onStep={openProcessStep}
            onClose={() => setAssistantOpen(false)}
          />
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

      <SettingsDialog
        open={dialog() === 'settings'}
        onClose={() => setDialog(undefined)}
        settings={state.settings}
        wallpaper={space().wallpaper}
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
        windows={windowCommands()}
        commands={systemCommands()}
      />
    </div>
  );
}

const HIDDEN_TARGET = {
  x: 0,
  y: 0,
  w: 0,
  h: 0,
  scale: 0,
  ry: 0,
  rz: 0,
  opacity: 0,
  type: 'hidden',
  z: 0,
} as const;

const WINDOW_FALLBACK = {
  id: 'unknown',
  kind: 'native',
  color: '#93C7BC',
  icon: 'window',
  nameKey: 'demoVariants.wtTitle',
  moodKey: 'demoVariants.wtTitle',
} as const;

/**
 * Every window id of every space, catalog windows first, in an order that
 * only grows. Moving or replacing an iframe in the document loads it again,
 * so the window layer keeps one place per window for good and a space change
 * only shows and hides windows; they stack by `z-index`, not document order.
 */
function windowLayerIds(
  previous: readonly string[],
  spaces: readonly { windows: readonly { id: string }[] }[]
): string[] {
  const ids = [...previous];
  for (const id of [
    ...WINDOWS.map((def) => def.id),
    ...spaces.flatMap((entry) => entry.windows.map((win) => win.id)),
  ]) {
    if (!ids.includes(id)) ids.push(id);
  }
  return ids.length === previous.length ? (previous as string[]) : ids;
}

/** A live frame, which says when it goes so its readiness is forgotten. */
function LiveSlot(props: {
  id: string;
  name: string;
  route: string;
  phone: boolean;
  ready: boolean;
  onPainted: () => void;
  onReady: () => void;
  onReload: () => void;
  onStart: () => void;
  onGone: () => void;
  onLocation: (path: string) => void;
  connect: (post: FramePost) => void;
}) {
  onMount(() => props.onStart());
  onCleanup(() => props.onGone());
  return (
    <LiveFrame
      name={props.name}
      route={props.route}
      phone={props.phone}
      ready={props.ready}
      onPainted={props.onPainted}
      onReady={props.onReady}
      onReload={props.onReload}
      onLocation={props.onLocation}
      connect={props.connect}
    />
  );
}
