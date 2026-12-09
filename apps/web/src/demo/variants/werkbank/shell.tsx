/**
 * Werkbank: a UI kit over Macro (see README.md). A desktop with a menu line
 * on top and a dock at the foot around one live frame of the real Macro app,
 * driven by `createFrameEngine`. On desktop and tablet Macro's panes are the
 * windows of a see-through desk (`?demo-layout=float`); a dock press opens or
 * raises a module's window (`engine.window`), and `werkbank.window_open`
 * times it. The menu line's menus, the window keys and the dock's tiles all
 * ask the frame for the same window ops. Phones get the frame in Macro's phone
 * layout and a bottom bar.
 */
import {
  formatLocale,
  interfaceLanguage,
  nativeLanguageName,
  t,
} from '@app/lib/i18n';
import {
  createMemo,
  createSignal,
  onCleanup,
  onMount,
  Show,
  untrack,
} from 'solid-js';
import { getDemoStore } from '../../store/current';
import { themeRequest } from '../../studio/engine/theme-request';
import { startVariantBridge } from '../frame-env';
import {
  VARIANT_VIEW,
  type VariantKey,
  type VariantNavMessage,
  type VariantRect,
  type VariantWindowInfo,
  type VariantWindowOp,
  type VariantWindowsMessage,
} from '../frame-messages';
import { kitBrandTokens, useKitBrand } from '../kit/brand';
import { createFrameEngine } from '../kit/frame-engine';
import {
  createSystemDark,
  KIT_PHONE_MAX_WIDTH,
  KitRoot,
  type KitShellProps,
} from '../kit/kit-root';
import {
  idAt,
  type KitModuleGroup,
  launchAction,
  liveModules,
  moduleGroups,
  moduleMeta,
  navItemOf,
  phoneModules,
  windowMarks,
} from '../kit/launcher';
import { LiveFrame } from '../kit/live-frame';
import { browserStorage } from '../kit/persist';
import { createWindowOpenTracker } from '../kit/window-open';
import { takeUiKitTheme } from '../ui-request';
import { isLive, NATIVE_VIEWS, OWN_LOOK } from './catalog';
import { formatClock, untilNextMinute } from './clock';
import {
  cyclePane,
  frontWindow,
  minimizedWindows,
  panesToTell,
  snapKeyAction,
  windowName,
} from './desk';
import { werkbankKeyOf } from './keys';
import { Launcher } from './launcher';
import {
  type MenuAction,
  type MenuContext,
  type MenuItemId,
  menuAction,
  menuModel,
} from './menus';
import { kitStore, SCHEMA, type WerkbankTheme } from './state';
import { type Popup, Topline } from './topline';
import './werkbank.css';

/** A Macro module's own route. */
function moduleRoute(id: string): string {
  return navItemOf(id)?.href ?? `/${id}`;
}

/**
 * How long the desk stays quiet before the dock tells the front window where
 * to fly when it is minimized, so the tell never lands in an opening flight.
 */
export const TELL_QUIET_MS = 700;

type WindowKeyPress = Extract<
  VariantKey,
  { key: 'cycle' | 'snap' | 'minimize' | 'close' | 'overview' | 'desktop' }
>;

export function WerkbankShell(props: KitShellProps) {
  const storage = browserStorage();
  const saved = kitStore.load(storage);
  // A kit link's `?demo-theme=` opens the kit in that mode, once.
  const linkedTheme = themeRequest(takeUiKitTheme());
  if (linkedTheme) {
    saved.theme = linkedTheme === 'system' ? 'auto' : linkedTheme;
    kitStore.save(storage, saved);
  }
  const [width, setWidth] = createSignal(window.innerWidth);
  const phone = () => width() <= KIT_PHONE_MAX_WIDTH;
  /** What the kit shows: a Macro module, or one of its own views. */
  const [active, setActive] = createSignal(saved.active);
  const [theme, setTheme] = createSignal<WerkbankTheme>(saved.theme);
  const [followBrand, setFollowBrand] = createSignal(saved.followBrand);
  const [popup, setPopup] = createSignal<Popup | undefined>();
  const [now, setNow] = createSignal(new Date());
  const systemDark = createSystemDark();
  const resolvedTheme = (): 'light' | 'dark' => {
    const chosen = theme();
    if (chosen === 'auto') return systemDark() ? 'dark' : 'light';
    return chosen;
  };
  const brand = useKitBrand({ follow: followBrand, theme: resolvedTheme });

  const startAt = isLive(saved.active) ? saved.active : 'home';
  const engine = createFrameEngine({
    spanPrefix: 'werkbank',
    startAt,
    route: moduleRoute(startAt),
    phone: untrack(phone),
    isLive,
    kindOf: (id) => (isLive(id) ? 'macro' : 'native'),
    liveIds: () => live().map((item) => item.id),
  });
  const live = () => liveModules(engine.state.nav, isLive);
  const nativeIds = NATIVE_VIEWS.map((view) => view.id);
  const groups = createMemo(() => moduleGroups(live(), nativeIds));
  /** A phone's bar: four of Macro's modules, then the kit's own views. */
  const phoneGroups = (): KitModuleGroup[] => [
    { id: 'start', ids: phoneModules(live().map((item) => item.id)) },
    ...(nativeIds.length > 0
      ? [{ id: 'native' as const, ids: nativeIds }]
      : []),
  ];
  /** Macro's panes float as windows everywhere but on a phone. */
  const desk = () => props.layout === 'windows' && !engine.start().phone;
  const tracker = createWindowOpenTracker('werkbank');
  const marks = createMemo(() => windowMarks(engine.windows()));
  const front = createMemo(() => frontWindow(engine.windows()));
  const away = createMemo(() => minimizedWindows(engine.windows()));
  const overview = () => engine.state.windows?.overview === true;
  const deskOn = () => engine.state.windows?.desktop === true;
  const menuContext = (): MenuContext => ({
    windows: engine.windows(),
    overview: overview(),
    desktop: deskOn(),
  });
  const menus = createMemo(() => menuModel(menuContext()));
  let deskHost: HTMLDivElement | undefined;

  /** `element`'s box in the frame's pixels: a window flies out of or into it. */
  const boxOf = (element: Element | null): VariantRect | undefined => {
    if (!element || !deskHost) return undefined;
    const box = element.getBoundingClientRect();
    const origin = deskHost.getBoundingClientRect();
    return {
      left: box.left - origin.left,
      top: box.top - origin.top,
      width: box.width,
      height: box.height,
    };
  };
  const launcherBox = (id: string) =>
    boxOf(document.querySelector(`[data-kit-launch="${id}"]`));
  /** Where a minimized window flies: the dock's right part, at its stack. */
  const putAwayBox = () => boxOf(document.querySelector('[data-wb-stack]'));
  const awayBox = (pane: string) =>
    boxOf(document.querySelector(`[data-wb-away="${pane}"]`));

  const save = (id: string = active()) => {
    kitStore.save(storage, {
      schema: SCHEMA,
      active: id,
      followBrand: followBrand(),
      theme: theme(),
    });
  };
  const remember = (id: string) => {
    setActive(id);
    save(id);
  };
  const chooseTheme = (next: WerkbankTheme) => {
    setTheme(next);
    save();
  };
  const chooseFollow = (follow: boolean) => {
    setFollowBrand(follow);
    save();
  };

  /** A dock press: open (or raise) the module, or show a kit view. */
  const open = (id: string, newWindow = false) => {
    setPopup(undefined);
    if (!isLive(id)) {
      engine.instant(id, engine.at());
      remember(id);
      return;
    }
    const fromView = !isLive(active());
    remember(id);
    if (desk()) {
      const mark = marks()[id];
      if (launchAction(mark, { newWindow }) === 'home') {
        engine.send({ type: VARIANT_VIEW, viewId: id });
        return;
      }
      const trace = tracker.start(id, { mark, newWindow, from: 'launcher' });
      engine.window(
        { op: 'open', viewId: id, newWindow, from: launcherBox(id) },
        { trace }
      );
      return;
    }
    // Back from a kit view, the frame shows the module as it was; a press
    // on the module in front takes it home, as its sidebar row would.
    if (engine.show(id) || fromView) return;
    engine.send({ type: VARIANT_VIEW, viewId: id });
  };

  // --- Window ops --------------------------------------------------------------

  /** Asks the frame for `op`, a minimize flying to the dock's right part. */
  const runOp = (op: VariantWindowOp) => {
    if (!desk()) return;
    if (op.op === 'minimize') {
      engine.window({ ...op, from: putAwayBox() });
      return;
    }
    engine.window(op);
  };
  const runAction = (action: MenuAction) => {
    if (action.kind === 'window') {
      const op = action.op;
      if (op.op === 'restore' && 'pane' in op) {
        engine.window({ ...op, from: awayBox(op.pane) });
      } else {
        runOp(op);
      }
    } else if (action.kind === 'command') engine.command(action.command);
    else if (action.kind === 'open') open(action.viewId, true);
    else props.onExit();
  };
  const runMenu = (id: MenuItemId) => {
    setPopup(undefined);
    const action = menuAction(id, menuContext());
    if (action) runAction(action);
  };
  const toggleOverview = () => {
    setPopup(undefined);
    runOp({ op: 'overview', on: !overview() });
  };
  const restoreAway = (win: VariantWindowInfo, from: HTMLElement) => {
    setPopup(undefined);
    engine.window({ op: 'restore', pane: win.pane, from: boxOf(from) });
  };

  /** A window key, pressed on the page or passed on by the frame. */
  const runWindowKey = (key: WindowKeyPress) => {
    if (!desk()) return;
    const win = front();
    if (key.key === 'overview') toggleOverview();
    else if (key.key === 'desktop') runOp({ op: 'desktop', on: !deskOn() });
    else if (key.key === 'cycle') {
      const pane = cyclePane(engine.windows(), key.back);
      if (pane) runOp({ op: 'focus', pane });
    } else if (!win) return;
    else if (key.key === 'minimize') {
      runOp({ op: 'minimize', pane: win.pane });
    } else if (key.key === 'close') {
      if (engine.windows().length > 1) {
        runOp({ op: 'close', pane: win.pane });
      }
    } else {
      const action = snapKeyAction(key.dir, win);
      if (action === 'left' || action === 'right') {
        runOp({ op: 'snap', pane: win.pane, zone: action });
      } else if (action === 'minimize') {
        runOp({ op: 'minimize', pane: win.pane });
      } else runOp({ op: action, pane: win.pane });
    }
  };

  /** Escape: the popup goes, else the overview leaves. True when it did. */
  const pressEscape = (): boolean => {
    if (popup()) {
      setPopup(undefined);
      return true;
    }
    if (desk() && overview()) {
      runOp({ op: 'overview', on: false });
      return true;
    }
    return false;
  };

  const onNav = (nav: VariantNavMessage) => {
    engine.nav(nav);
    if (desk()) return;
    const shown = nav.active;
    if (!shown || !isLive(shown) || !isLive(active())) return;
    if (shown !== engine.at() && engine.settled()) {
      engine.follow(shown);
      remember(shown);
    }
  };

  // The window in front tells the frame where it flies when it is minimized
  // from its own title bar: the dock's right part (the frame keeps the
  // launcher box a window opened from, which is the module's dock icon). The
  // tell waits for the desk to be quiet so it never lands in an opening flight.
  let tellTimer: ReturnType<typeof setTimeout> | undefined;
  let told = new Set<string>();
  const tellFront = () => {
    if (!desk() || overview() || deskOn()) return;
    const result = panesToTell(engine.windows(), told);
    told = result.told;
    const from = putAwayBox();
    if (!from) return;
    for (const pane of result.tell) {
      engine.window({ op: 'focus', pane, from });
    }
  };
  onCleanup(() => clearTimeout(tellTimer));
  const onWindows = (report: VariantWindowsMessage) => {
    engine.windowsReport(report);
    tracker.report(engine.windows());
    clearTimeout(tellTimer);
    tellTimer = setTimeout(tellFront, TELL_QUIET_MS);
  };
  const onFrameKey = (key: VariantKey) => {
    if (key.key === 'tab') {
      const id = idAt(key.n, groups());
      if (id) open(id);
    } else if (key.key === 'escape') {
      if (!pressEscape() && !isLive(active())) remember(engine.at());
    } else if (
      key.key === 'cycle' ||
      key.key === 'snap' ||
      key.key === 'minimize' ||
      key.key === 'close' ||
      key.key === 'overview' ||
      key.key === 'desktop'
    ) {
      runWindowKey(key);
    }
  };
  const onReload = () => {
    engine.reload();
    told = new Set();
    if (isLive(active())) engine.show(active());
  };

  onMount(() => {
    // The page's writes reach the frame, and the frame's reach the page.
    const bridge = startVariantBridge(getDemoStore());
    onCleanup(() => bridge.stop());
    const onResize = () => {
      const wasPhone = phone();
      setWidth(window.innerWidth);
      if (phone() === wasPhone) return;
      setPopup(undefined);
      // Once per crossing: a new frame in the other layout.
      const tab = isLive(active()) ? active() : engine.at();
      told = new Set();
      engine.restart(phone(), tab, moduleRoute(tab));
    };
    const onKeyDown = (event: KeyboardEvent) => {
      const key = werkbankKeyOf(event, { windows: desk() });
      if (!key) return;
      if (key.key === 'escape') {
        if (pressEscape()) event.preventDefault();
        return;
      }
      event.preventDefault();
      if (key.key === 'tab') {
        const id = idAt(key.n, groups());
        if (id) open(id);
      } else runWindowKey(key);
    };
    // The clock ticks on the full minute.
    let tick: ReturnType<typeof setTimeout> | undefined;
    const schedule = () => {
      tick = setTimeout(() => {
        setNow(new Date());
        schedule();
      }, untilNextMinute(Date.now()));
    };
    schedule();
    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onKeyDown);
    onCleanup(() => {
      clearTimeout(tick);
      engine.dispose();
      tracker.dispose();
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
    });
  });

  /** The launcher entry in front. */
  const current = () => {
    if (desk() && isLive(active())) {
      const win = front();
      return win?.viewId ?? win?.native;
    }
    return active();
  };
  /** The name beside the kit's mark: the front window's module. */
  const appName = () => {
    const win = front();
    if (!desk() || !win) return undefined;
    return windowName(win) || undefined;
  };
  const clock = () => formatClock(now(), formatLocale());

  return (
    <KitRoot
      variant={props.variant}
      kit={props.kit}
      layout={props.layout}
      width={width()}
      theme={resolvedTheme()}
      class="wb-root"
      data-demo-trigger-hidden=""
      style={kitBrandTokens(brand.brand(), OWN_LOOK)}
    >
      <Show when={!phone()}>
        <Topline
          brandName={brand.name() ?? 'Werkbank'}
          appName={appName()}
          menus={menus()}
          popup={popup()}
          onPopup={setPopup}
          onRun={runMenu}
          theme={theme()}
          onTheme={chooseTheme}
          followBrand={followBrand()}
          canFollowBrand={brand.name() !== undefined}
          onFollowBrand={chooseFollow}
          languageName={nativeLanguageName(interfaceLanguage())}
          clock={clock()}
          onSearch={() => {
            setPopup(undefined);
            engine.command('search');
          }}
          onExit={props.onExit}
        />
      </Show>
      <main class="wb-main" aria-label={t('demoVariants.werkbankWorkspace')}>
        <div
          class="wb-frame-host"
          ref={deskHost}
          data-desk={desk() ? '' : undefined}
        >
          {/* A new start (the phone width crossed) loads a new frame here. */}
          <Show when={engine.start()} keyed>
            {(start) => (
              <LiveFrame
                kit={props.kit}
                spanPrefix="werkbank"
                class="wb-frame"
                name={t('demoVariants.werkbankWorkspace')}
                route={start.route}
                phone={start.phone}
                float={props.layout === 'windows' && !start.phone}
                onWindows={onWindows}
                cause={start.cause}
                ready={engine.state.ready}
                onPainted={engine.painted}
                onReady={engine.ready}
                onReload={onReload}
                onLocation={engine.location}
                onNav={onNav}
                onKey={onFrameKey}
                connect={engine.connect}
              />
            )}
          </Show>
        </div>
        <Show when={!engine.state.painted}>
          <div class="wb-poster" role="status">
            {t('demoVariants.werkbankLoading', {
              name: moduleMeta(engine.at()).label(),
            })}
          </div>
        </Show>
      </main>
      <Show when={popup()}>
        <div class="wb-scrim" onPointerDown={() => setPopup(undefined)} />
      </Show>
      <Launcher
        groups={phone() ? phoneGroups() : groups()}
        active={current()}
        nav={engine.state.nav}
        marks={marks()}
        phone={phone()}
        width={width()}
        away={away()}
        windowCount={engine.windows().length}
        overview={overview()}
        popup={popup()}
        onPopup={setPopup}
        onOpen={open}
        onPreload={engine.preload}
        onRestore={restoreAway}
        onOverview={toggleOverview}
        onSearch={() => engine.command('search')}
        onCreate={() => engine.command('create')}
        onExit={props.onExit}
      />
    </KitRoot>
  );
}
