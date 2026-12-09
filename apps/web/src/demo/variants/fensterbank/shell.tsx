/**
 * Fensterbank: a UI kit over Macro (see README.md). A classic desktop: a
 * wallpaper with a few shortcut tiles, Macro's panes as windows of a
 * see-through desk (`?demo-layout=float`) and a taskbar along the foot with a
 * start button and menu, the pinned modules, one button per open window and a
 * tray with notifications, quick settings and the clock. One live frame of the
 * real Macro app, driven by `createFrameEngine`; a launcher press opens or
 * raises a module's window (`engine.window`), and `fensterbank.window_open`
 * times it. Phones get the frame in Macro's phone layout and a bottom bar.
 */
import { t } from '@app/lib/i18n';
import {
  createMemo,
  createSignal,
  onCleanup,
  onMount,
  Show,
  untrack,
} from 'solid-js';
import { createStore } from 'solid-js/store';
import { getDemoStore } from '../../store/current';
import { themeRequest } from '../../studio/engine/theme-request';
import { startVariantBridge } from '../frame-env';
import {
  VARIANT_VIEW,
  type VariantKey,
  type VariantNavMessage,
  type VariantRect,
  type VariantWindowInfo,
  type VariantWindowsMessage,
} from '../frame-messages';
import { kitBrandTokens, useKitBrand } from '../kit/brand';
import { WINDOW_SOFT_CAP } from '../kit/desk-layout';
import { type SnapZone, snapRect } from '../kit/float/geometry';
import { createFrameEngine } from '../kit/frame-engine';
import { altReleased } from '../kit/keys';
import {
  createSystemDark,
  KIT_PHONE_MAX_WIDTH,
  KitRoot,
  type KitShellProps,
} from '../kit/kit-root';
import {
  idAt,
  launchAction,
  liveModules,
  moduleGroups,
  moduleMeta,
  navItemOf,
  phoneModules,
  recentWindows,
  windowMarks,
} from '../kit/launcher';
import { LiveFrame } from '../kit/live-frame';
import { browserStorage } from '../kit/persist';
import {
  createWindowOpenTracker,
  type WindowOpenFrom,
} from '../kit/window-open';
import { takeUiKitTheme } from '../ui-request';
import {
  DESKTOP_TILE_IDS,
  isLive,
  MAX_PINNED,
  MAX_RECENT,
  MAX_TILES,
  OWN_LOOK,
} from './catalog';
import { DesktopTiles, Wallpaper } from './desktop';
import { Notifications, QuickSettings } from './flyouts';
import { shellKeyOf, snapKeyAction } from './keys';
import {
  PREVIEW_EVENT,
  readPreviewRequest,
  readSnapRequest,
  readSwitchRequest,
  SNAP_EVENT,
  SWITCH_END_EVENT,
  SWITCH_EVENT,
} from './page-link';
import { StartMenu } from './start-menu';
import { type FensterbankState, kitStore, type ThemeChoice } from './state';
import { Switcher, type SwitcherItem } from './switcher';
import { PhoneBar, Taskbar, type TrayPanel } from './taskbar';
import {
  deskIsEmpty,
  desktopTiles,
  frontWindow,
  pushRecent,
  shownPinned,
  stepIndex,
  type TaskItem,
  taskAction,
  taskItems,
  taskOrder,
  togglePin,
  totalUnread,
  unreadEntries,
  windowLabel,
} from './taskbar-model';
import './fensterbank.css';

/** A Macro module's home route and name, for naming its windows. */
function moduleOf(id: string) {
  return { href: navItemOf(id)?.href, label: moduleMeta(id).label };
}

/** A Macro module's own route. */
function moduleRoute(id: string): string {
  return navItemOf(id)?.href ?? `/${id}`;
}

/**
 * The page lost focus while the switcher showed (the person switched apps):
 * with no Alt release on its way, it commits after this long.
 */
export const SWITCHER_BLUR_MS = 900;
/** How long the "many windows" notice stays. */
export const NOTICE_MS = 3500;

type Popover = 'start' | 'quick' | 'notify';
type Switching = { order: string[]; index: number };

export function FensterbankShell(props: KitShellProps) {
  const storage = browserStorage();
  const saved = kitStore.load(storage);
  // A kit link's `?demo-theme=` opens the kit in that mode, once.
  const linkedTheme = themeRequest(takeUiKitTheme());
  if (linkedTheme) {
    saved.theme = linkedTheme;
    kitStore.save(storage, saved);
  }
  const [state, setState] = createStore<FensterbankState>(saved);
  const persist = () => kitStore.save(storage, state);

  const [width, setWidth] = createSignal(window.innerWidth);
  const phone = () => width() <= KIT_PHONE_MAX_WIDTH;
  const systemDark = createSystemDark();
  const theme = () => {
    if (state.theme === 'system') return systemDark() ? 'dark' : 'light';
    return state.theme;
  };
  const brand = useKitBrand({ follow: () => state.followBrand, theme });

  const startAt = state.active;
  const engine = createFrameEngine({
    spanPrefix: 'fensterbank',
    startAt,
    route: moduleRoute(startAt),
    phone: untrack(phone),
    isLive,
    kindOf: () => 'macro',
    liveIds: () => liveIds(),
  });
  const live = () => liveModules(engine.state.nav, isLive);
  const liveIds = createMemo(() => live().map((item) => item.id));
  const groups = createMemo(() => moduleGroups(live(), []));
  /** Macro's panes float as windows everywhere but on a phone. */
  const desk = () => props.layout === 'windows' && !engine.start().phone;
  const tracker = createWindowOpenTracker('fensterbank');
  const marks = createMemo(() => windowMarks(engine.windows()));
  const pinned = createMemo(() => shownPinned(state.pinned, liveIds()));
  const recent = createMemo(() =>
    state.recent.filter((id) => liveIds().includes(id))
  );
  const tiles = createMemo(() =>
    desktopTiles(liveIds(), DESKTOP_TILE_IDS, MAX_TILES)
  );
  const showingDesktop = () => engine.state.windows?.desktop === true;

  // --- The taskbar's windows ------------------------------------------------

  const order = createMemo<string[]>(
    (previous) => taskOrder(previous, engine.windows()),
    []
  );
  /** A window's name: its module's own on the module's home route. */
  const windowName = (win: VariantWindowInfo): string =>
    windowLabel(win, win.viewId ? moduleOf(win.viewId) : undefined);
  const tasks = createMemo(() =>
    taskItems(engine.windows(), order(), showingDesktop(), windowName)
  );
  /** The plain desktop shows its tiles while no window does. */
  const tilesAway = () =>
    engine.state.windows === undefined ||
    !deskIsEmpty(engine.windows(), showingDesktop());
  const unread = createMemo(() =>
    unreadEntries(engine.state.nav?.unread, liveIds())
  );

  // --- Boxes in the frame's pixels (a window flies to or from them) ---------

  let deskHost: HTMLDivElement | undefined;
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
  const launcherBox = (id: string): VariantRect | undefined =>
    boxOf(
      document.querySelector(
        `[data-kit-launch="${id}"], [data-fb-shortcut="${id}"]`
      )
    );
  const taskBox = (pane: string): VariantRect | undefined =>
    boxOf(document.querySelector(`[data-fb-task="${pane}"]`));

  // --- Popovers: the start menu and the tray's two flyouts --------------------

  const [popover, setPopover] = createSignal<Popover>();
  const closePopover = (focusOpener = false) => {
    const was = popover();
    if (!was) return;
    setPopover(undefined);
    if (!focusOpener) return;
    const opener = document.querySelector<HTMLElement>(
      was === 'start' ? '[data-fb-start]' : `[data-fb-tray="${was}"]`
    );
    opener?.focus();
  };
  const togglePopover = (next: Popover) => {
    setPopover(popover() === next ? undefined : next);
  };
  const trayPanel = (): TrayPanel | undefined => {
    const open = popover();
    return open === 'quick' || open === 'notify' ? open : undefined;
  };

  // --- Notices ----------------------------------------------------------------

  const [notice, setNotice] = createSignal<number>();
  let noticeTimer: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => clearTimeout(noticeTimer));
  const say = (count: number) => {
    clearTimeout(noticeTimer);
    setNotice(count);
    noticeTimer = setTimeout(() => setNotice(undefined), NOTICE_MS);
  };

  // --- Opening ----------------------------------------------------------------

  const remember = (id: string) => {
    setState({
      active: id,
      recent: pushRecent(state.recent, id, MAX_RECENT),
    });
    persist();
  };

  /** A launcher press: open (or raise) the module, or take its window home. */
  const open = (
    id: string,
    newWindow = false,
    from: WindowOpenFrom = 'launcher'
  ) => {
    const box = launcherBox(id);
    setPopover(undefined);
    remember(id);
    if (!desk()) {
      // The frame shows the module; a press on the one in front takes it home.
      if (!engine.show(id)) engine.send({ type: VARIANT_VIEW, viewId: id });
      return;
    }
    const mark = marks()[id];
    if (launchAction(mark, { newWindow }) === 'home') {
      engine.send({ type: VARIANT_VIEW, viewId: id });
      return;
    }
    const opens = !mark || newWindow;
    if (opens && engine.windows().length >= WINDOW_SOFT_CAP)
      say(engine.windows().length + 1);
    const trace = tracker.start(id, { mark, newWindow, from });
    engine.window({ op: 'open', viewId: id, newWindow, from: box }, { trace });
  };

  const openFromKey = (id: string) => open(id, false, 'key');

  /** A press on a window's button: minimize it, bring it back, or raise it. */
  const pressTask = (item: TaskItem, button: HTMLElement) => {
    setPopover(undefined);
    const action = taskAction(item, showingDesktop());
    engine.window({ op: action, pane: item.pane, from: boxOf(button) });
  };

  const toggleDesktop = () =>
    engine.window({ op: 'desktop', on: !showingDesktop() });
  const toggleOverview = () =>
    engine.window({
      op: 'overview',
      on: !(engine.state.windows?.overview ?? false),
    });

  // --- The window in front and the window keys ---------------------------------

  const front = (): VariantWindowInfo | undefined => {
    const list = engine.windows();
    return (
      frontWindow(list) ??
      [...list].reverse().find((win) => win.state !== 'min')
    );
  };
  const onFront = (run: (win: VariantWindowInfo) => void) => {
    const win = front();
    if (win) run(win);
  };
  const minimizeFront = () =>
    onFront((win) =>
      engine.window({ op: 'minimize', pane: win.pane, from: taskBox(win.pane) })
    );
  const snapFront = (dir: 'left' | 'right' | 'up' | 'down') =>
    onFront((win) => {
      const action = snapKeyAction(dir, win);
      if (action === 'left' || action === 'right')
        engine.window({ op: 'snap', pane: win.pane, zone: action });
      else if (action === 'minimize') minimizeFront();
      else engine.window({ op: action, pane: win.pane });
    });

  // --- The window switcher (Alt+` or Ctrl+Alt+Tab, while Alt is held) ------------

  /** The windows, most recently used first. */
  let mru: string[] = [];
  const [switching, setSwitching] = createSignal<Switching>();
  let blurTimer: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => clearTimeout(blurTimer));
  const endSwitch = () => {
    clearTimeout(blurTimer);
    blurTimer = undefined;
    setSwitching(undefined);
    mru = recentWindows(mru, engine.windows());
  };
  /** Steps to the next window (back: the previous); nothing moves yet. */
  const stepSwitch = (back: boolean) => {
    const running = switching();
    const list = running?.order ?? recentWindows(mru, engine.windows());
    if (list.length < 2) return;
    setPopover(undefined);
    setSwitching({
      order: list,
      index: stepIndex(running?.index ?? 0, back ? -1 : 1, list.length),
    });
  };
  /** Alt let go: the window the switcher points at comes forward, once. */
  const commitSwitch = () => {
    const running = switching();
    if (!running) return;
    const pane = running.order[running.index];
    // Index 0 is the window in front when the switcher opened.
    if (pane && running.index !== 0)
      engine.window({ op: 'focus', pane, from: taskBox(pane) });
    endSwitch();
  };
  const pickSwitch = (pane: string) => {
    engine.window({ op: 'focus', pane, from: taskBox(pane) });
    endSwitch();
  };
  const blurSwitch = () => {
    if (!switching()) return;
    clearTimeout(blurTimer);
    blurTimer = setTimeout(commitSwitch, SWITCHER_BLUR_MS);
  };
  const switcherItems = (running: Switching): SwitcherItem[] =>
    running.order.map((pane) => {
      const win = engine.windows().find((each) => each.pane === pane);
      return { pane, id: win?.viewId, title: win ? windowName(win) : '' };
    });

  type WindowKey =
    | { key: 'snap'; dir: 'left' | 'right' | 'up' | 'down' }
    | { key: 'minimize' | 'close' | 'overview' | 'desktop' };
  const runWindowKey = (key: WindowKey) => {
    if (!desk()) return;
    if (key.key === 'snap') snapFront(key.dir);
    else if (key.key === 'minimize') minimizeFront();
    else if (key.key === 'close')
      onFront((win) => engine.window({ op: 'close', pane: win.pane }));
    else if (key.key === 'overview') toggleOverview();
    else toggleDesktop();
  };

  // --- Frame reports and requests ----------------------------------------------

  const onNav = (nav: VariantNavMessage) => {
    engine.nav(nav);
    if (desk()) return;
    const shown = nav.active;
    if (!shown) return;
    if (shown !== engine.at() && engine.settled()) {
      engine.follow(shown);
      setState('active', shown);
      persist();
    }
  };
  const onWindows = (report: VariantWindowsMessage) => {
    engine.windowsReport(report);
    const list = engine.windows();
    tracker.report(list);
    if (!switching()) mru = recentWindows(mru, list);
    // The module in front is the arrangement's: a restart at the phone
    // width opens there.
    const id = frontWindow(list)?.viewId;
    if (!id || id === state.active || !liveIds().includes(id)) return;
    engine.follow(id);
    setState('active', id);
    persist();
  };
  const onFrameKey = (key: VariantKey) => {
    if (key.key === 'tab') {
      const id = idAt(key.n, groups());
      if (id) openFromKey(id);
    } else if (key.key === 'escape') {
      if (switching()) endSwitch();
      else closePopover();
    } else if (key.key === 'cycle-end') commitSwitch();
    else if (key.key === 'cycle') stepSwitch(key.back);
    else if (key.key !== 'focus') runWindowKey(key);
  };
  const onReload = () => {
    engine.reload();
    engine.show(state.active);
  };

  // --- Snap preview: where a layout cell would put the window -----------------

  const [preview, setPreview] = createSignal<VariantRect>();
  const showPreview = (zone: SnapZone | undefined) => {
    if (!zone || !deskHost) {
      setPreview(undefined);
      return;
    }
    const area = { width: deskHost.clientWidth, height: deskHost.clientHeight };
    setPreview(snapRect(zone, area));
  };

  /** The requests the title bars (in the frame's document) make of the page. */
  const frameHost = (element: HTMLDivElement) => {
    deskHost = element;
    const onSnap = (event: Event) => {
      const request = readSnapRequest(event);
      setPreview(undefined);
      if (request)
        engine.window({ op: 'snap', pane: request.pane, zone: request.zone });
    };
    const onSwitch = (event: Event) => {
      const { back } = readSwitchRequest(event);
      stepSwitch(back);
    };
    const onPreview = (event: Event) => showPreview(readPreviewRequest(event));
    element.addEventListener(SNAP_EVENT, onSnap);
    element.addEventListener(SWITCH_EVENT, onSwitch);
    element.addEventListener(SWITCH_END_EVENT, commitSwitch);
    element.addEventListener(PREVIEW_EVENT, onPreview);
    onCleanup(() => {
      element.removeEventListener(SNAP_EVENT, onSnap);
      element.removeEventListener(SWITCH_EVENT, onSwitch);
      element.removeEventListener(SWITCH_END_EVENT, commitSwitch);
      element.removeEventListener(PREVIEW_EVENT, onPreview);
    });
  };

  // --- Outside systems: size, keys, pointer -----------------------------------

  /** A key while the switcher shows: it steps, picks or leaves. */
  const switcherKey = (event: KeyboardEvent): boolean => {
    if (event.key === 'Escape') {
      endSwitch();
      return true;
    }
    if (event.key === 'Enter') {
      commitSwitch();
      return true;
    }
    const forward = event.key === 'ArrowRight' || event.key === 'ArrowDown';
    const back = event.key === 'ArrowLeft' || event.key === 'ArrowUp';
    if (!forward && !back) return false;
    stepSwitch(back);
    return true;
  };

  onMount(() => {
    // The page's writes reach the frame, and the frame's reach the page.
    const bridge = startVariantBridge(getDemoStore());
    onCleanup(() => bridge.stop());

    const onResize = () => {
      const wasPhone = phone();
      setWidth(window.innerWidth);
      if (phone() === wasPhone) return;
      setPopover(undefined);
      endSwitch();
      // Once per crossing: a new frame in the other layout.
      const tab = liveIds().includes(state.active) ? state.active : 'home';
      engine.restart(phone(), tab, moduleRoute(tab));
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (switching() && switcherKey(event)) {
        event.preventDefault();
        return;
      }
      if (event.key === 'Escape' && popover()) {
        event.preventDefault();
        closePopover(true);
        return;
      }
      const key = shellKeyOf(event, { desk: desk() });
      if (!key) return;
      event.preventDefault();
      if (event.repeat) return;
      if (key.key === 'entry') {
        const id = idAt(key.n, groups());
        if (id) openFromKey(id);
      } else if (key.key === 'start') togglePopover('start');
      else if (key.key === 'switch') stepSwitch(key.back);
      else runWindowKey(key);
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (altReleased(event)) commitSwitch();
    };
    const onPointerDown = (event: PointerEvent) => {
      if (!popover()) return;
      const target = event.target;
      if (
        target instanceof Element &&
        target.closest('.fb-popover, [data-fb-start], [data-fb-tray]')
      )
        return;
      setPopover(undefined);
    };
    // Focus moving into the frame (or away) puts the popovers away.
    const onBlur = () => {
      setPopover(undefined);
      blurSwitch();
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    document.addEventListener('pointerdown', onPointerDown, true);
    onCleanup(() => {
      engine.dispose();
      tracker.dispose();
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('pointerdown', onPointerDown, true);
    });
  });

  // --- Derived display -----------------------------------------------------------

  /** The entry in front. */
  const current = (): string | undefined => {
    if (desk()) return frontWindow(engine.windows())?.viewId;
    return engine.state.nav?.active ?? state.active;
  };
  const setTheme = (choice: ThemeChoice) => {
    setState('theme', choice);
    persist();
  };
  const setFollowBrand = (follow: boolean) => {
    setState('followBrand', follow);
    persist();
  };
  const togglePinned = (id: string) => {
    setState('pinned', togglePin(state.pinned, id, MAX_PINNED));
    persist();
  };
  const quickSettings = (embedded: boolean) => (
    <QuickSettings
      theme={state.theme}
      onTheme={setTheme}
      brandName={brand.name()}
      followBrand={state.followBrand}
      onFollowBrand={setFollowBrand}
      onOverview={
        desk()
          ? () => {
              setPopover(undefined);
              toggleOverview();
            }
          : undefined
      }
      embedded={embedded}
    />
  );

  return (
    <KitRoot
      variant={props.variant}
      kit={props.kit}
      layout={props.layout}
      width={width()}
      theme={theme()}
      class="fb-root"
      data-desk={desk() ? '' : undefined}
      data-demo-trigger-hidden=""
      style={kitBrandTokens(brand.brand(), OWN_LOOK)}
    >
      <main class="fb-main" aria-label={t('demoVariants.fensterbankWorkspace')}>
        <Show when={desk()}>
          <Wallpaper />
        </Show>
        <div
          class="fb-frame-host"
          ref={frameHost}
          data-desk={desk() ? '' : undefined}
        >
          {/* A new start (the phone width crossed) loads a new frame here. */}
          <Show when={engine.start()} keyed>
            {(start) => (
              <LiveFrame
                kit={props.kit}
                spanPrefix="fensterbank"
                class="fb-frame"
                name={t('demoVariants.fensterbankWorkspace')}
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
          <Show when={preview()}>
            {(box) => (
              <div
                class="fb-snap-preview"
                data-fb-snap-preview
                aria-hidden="true"
                style={{
                  left: `${box().left}px`,
                  top: `${box().top}px`,
                  width: `${box().width}px`,
                  height: `${box().height}px`,
                }}
              />
            )}
          </Show>
        </div>
        <Show when={!engine.state.painted}>
          <div class="fb-poster" role="status">
            {t('demoVariants.fensterbankLoading', {
              name: moduleMeta(engine.at()).label(),
            })}
          </div>
        </Show>
        <Show when={desk()}>
          <DesktopTiles
            ids={tiles()}
            hidden={tilesAway()}
            onOpen={open}
            onPreload={engine.preload}
          />
        </Show>
        <Show when={notice()}>
          {(count) => (
            <p class="fb-notice" role="status">
              {t('demoVariants.fensterbankManyWindows', { count: count() })}
            </p>
          )}
        </Show>
        <Show when={switching()}>
          {(running) => (
            <Switcher
              items={switcherItems(running())}
              index={running().index}
              onPick={pickSwitch}
            />
          )}
        </Show>
      </main>
      <Show
        when={!phone()}
        fallback={
          <PhoneBar
            groups={groups()}
            ids={phoneModules(liveIds())}
            current={current()}
            nav={engine.state.nav}
            startOpen={popover() === 'start'}
            onOpen={open}
            onPreload={engine.preload}
            onSearch={() => engine.command('search')}
            onStart={() => togglePopover('start')}
          />
        }
      >
        <Taskbar
          groups={groups()}
          pinned={pinned()}
          current={current()}
          nav={engine.state.nav}
          marks={marks()}
          tasks={tasks()}
          desktop={showingDesktop()}
          startOpen={popover() === 'start'}
          tray={trayPanel()}
          unread={totalUnread(unread())}
          onOpen={open}
          onPreload={engine.preload}
          onStart={() => togglePopover('start')}
          onTask={pressTask}
          onTray={(panel) => togglePopover(panel)}
          onShowDesktop={toggleDesktop}
        />
      </Show>
      <Show when={popover() === 'start'}>
        <StartMenu
          phone={phone()}
          groups={groups()}
          pinned={pinned()}
          recent={recent()}
          current={current()}
          nav={engine.state.nav}
          marks={marks()}
          quick={phone() ? quickSettings(true) : undefined}
          onOpen={open}
          onPreload={engine.preload}
          onSearchMacro={() => {
            setPopover(undefined);
            engine.command('search');
          }}
          onCreate={() => {
            setPopover(undefined);
            engine.command('create');
          }}
          onExit={props.onExit}
          onTogglePin={togglePinned}
        />
      </Show>
      <Show when={popover() === 'quick'}>{quickSettings(false)}</Show>
      <Show when={popover() === 'notify'}>
        <Notifications entries={unread()} onOpen={(id) => open(id)} />
      </Show>
    </KitRoot>
  );
}
