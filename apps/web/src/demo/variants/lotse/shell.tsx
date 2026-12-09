/**
 * Lotse: a UI kit over Macro (see README.md). A desk where an AI pilot
 * works beside you in plain sight. The page draws the launcher on the left,
 * the pilot panel on the right and a timeline along the foot, around one
 * live frame of the real Macro app driven by `createFrameEngine`. On desktop
 * and tablet Macro's panes are the windows of a see-through desk
 * (`?demo-layout=float`); the pilot opens, raises and snaps them through the
 * same window ops a launcher press uses, and a cursor label on the page
 * marks the window it works in. Phones get the frame in Macro's phone layout,
 * a bottom bar and the panel as a sheet. The kit's own view (Today) draws
 * over Macro's API (`createKitBackend`) above the frame and reads again
 * whenever the world changes (the variant bridge).
 */
import { t } from '@app/lib/i18n';
import { fireAndForget } from '@core/util/fireAndForget';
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
  type VariantWindowsMessage,
} from '../frame-messages';
import { assistantLabel } from '../kit/assistant';
import { kitBrandTokens, useKitBrand } from '../kit/brand';
import { createKitBackend } from '../kit/data/kit-backend';
import { createFrameEngine } from '../kit/frame-engine';
import { altDigit, altPress, typingIn } from '../kit/keys';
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
import { createWindowWaiter, windowOf } from '../kit/window-wait';
import { takeUiKitTheme } from '../ui-request';
import { createArrangementWatch } from './arrangement-watch';
import { isLive, NATIVE_VIEWS, nativeView, OWN_LOOK } from './catalog';
import { canHalves } from './desk-fit';
import { Launcher } from './launcher';
import { type LogEntry, runningTask } from './pilot';
import { cursorPlace, targetModule } from './pilot-cursor';
import { PilotPanel } from './pilot-panel';
import { planForPrompt } from './pilot-plans';
import { createPilot, type PilotHost } from './pilot-runner';
import { EMPTY_WORLD, type PilotWorld, readWorld } from './pilot-world';
import { kitStore, LOG_KEEP, type LotseState } from './state';
import { Timeline } from './timeline';
import { TodayView } from './today-view';
import { Toolbar, toolLabel } from './toolbar';
import {
  type Command,
  type CommandEntry,
  type DockItem,
  dockAction,
  dockItems,
  frontWindow,
  mergeOrder,
  resolveCommand,
  type ToolId,
  toolStates,
} from './toolbar-model';
import './lotse.css';

/** A Macro module's own route. */
function moduleRoute(id: string): string {
  return navItemOf(id)?.href ?? `/${id}`;
}

/** How long a line about the last command stays under the toolbar. */
const STATUS_MS = 4000;
/** The element the toolbar's activity switch opens and closes. */
const STRIP_ID = 'lo-strip';

/** The page width from which the pilot panel opens beside the desk. */
export const PANEL_OPEN_MIN_WIDTH = 1100;

export function LotseShell(props: KitShellProps) {
  const storage = browserStorage();
  let state: LotseState = kitStore.load(storage);
  const save = (patch: Partial<LotseState>) => {
    state = { ...state, ...patch };
    kitStore.save(storage, state);
  };
  const [width, setWidth] = createSignal(window.innerWidth);
  const phone = () => width() <= KIT_PHONE_MAX_WIDTH;
  /** What the kit shows: a Macro module, or one of its own views. */
  const [active, setActive] = createSignal(state.active);
  /**
   * The panel beside the desk, and (apart) the sheet on a phone. Below 1100
   * px the rail and the panel would leave the desk about 540 px, so it opens
   * folded (the pilot switch and Alt+F open it).
   */
  const [panel, setPanel] = createSignal(
    state.panel && window.innerWidth > PANEL_OPEN_MIN_WIDTH
  );
  const [sheet, setSheet] = createSignal(false);
  const [log, setLog] = createSignal<LogEntry[]>(state.log);
  const [revision, setRevision] = createSignal(0);
  const [base, setBase] = createSignal<PilotWorld>(EMPTY_WORLD);
  const [deskSize, setDeskSize] = createSignal({ width: 0, height: 0 });
  /** Whether the pilot's timeline strip shows above the toolbar. */
  const [activity, setActivity] = createSignal(true);
  /** The dock's order: windows keep their place as stacking changes. */
  const [dockOrder, setDockOrder] = createSignal<readonly string[]>([]);
  /** What the last command did, for a few seconds. */
  const [status, setStatus] = createSignal<string>();
  let statusTimer: ReturnType<typeof setTimeout> | undefined;
  let commandInput: HTMLInputElement | undefined;
  /** Tells the person's window moves from the pilot's snaps. */
  const watch = createArrangementWatch();
  const backend = createKitBackend();
  const systemDark = createSystemDark();
  // A kit link's `?demo-theme=light|dark` opens the kit in that mode (once;
  // the kit has no theme setting of its own, so a reload follows the system).
  const linkedTheme = themeRequest(takeUiKitTheme());
  const theme = () =>
    linkedTheme === 'light' || linkedTheme === 'dark'
      ? linkedTheme
      : systemDark()
        ? 'dark'
        : 'light';
  const brand = useKitBrand({ follow: () => state.followBrand, theme });
  const persona = () => brand.assistant();

  const startAt = isLive(state.active) ? state.active : 'home';
  const engine = createFrameEngine({
    spanPrefix: 'lotse',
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
  const tracker = createWindowOpenTracker('lotse');
  const waiter = createWindowWaiter(() => engine.windows());
  const marks = createMemo(() => windowMarks(engine.windows()));
  let deskHost: HTMLDivElement | undefined;
  /** Whether the desk, as measured, holds two windows side by side. */
  const halves = () => canHalves(width(), deskSize().width);
  /** `entry`'s box in the frame's pixels: a window flies out of or into it. */
  const boxOf = (entry: Element | null): VariantRect | undefined => {
    if (!entry || !deskHost) return undefined;
    const box = entry.getBoundingClientRect();
    const origin = deskHost.getBoundingClientRect();
    return {
      left: box.left - origin.left,
      top: box.top - origin.top,
      width: box.width,
      height: box.height,
    };
  };
  /** Launcher entry `id`'s box. */
  const launcherBox = (id: string): VariantRect | undefined =>
    boxOf(document.querySelector(`[data-kit-launch="${id}"]`));
  const frontModule = () => {
    const front = [...engine.windows()]
      .reverse()
      .find((win) => win.state !== 'min');
    return front?.viewId ?? front?.native;
  };

  /** The kit's own view on show, if one is. */
  const shownView = () => (isLive(active()) ? undefined : active());

  const remember = (id: string) => {
    setActive(id);
    save({ active: id });
  };

  /** A launcher press: open (or raise) the module, or show a kit view. */
  const open = (id: string, newWindow = false) => {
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

  /** The world the pilot reports: Macro's data, and mail as the frame counts it. */
  const unreadMail = () => engine.state.nav?.unread.mail?.count ?? 0;
  const world = createMemo<PilotWorld>(() => ({
    ...base(),
    unreadMail: unreadMail(),
  }));
  let worldRead = 0;
  const readAgain = async () => {
    const mine = ++worldRead;
    try {
      const next = await readWorld(backend, unreadMail(), new Date());
      if (mine === worldRead) setBase(next);
    } catch (error) {
      console.error('[demo] Lotse world read failed', error);
    }
  };
  /** Macro's data may have changed: the board and the pilot read again. */
  const refresh = () => {
    setRevision((value) => value + 1);
    fireAndForget(readAgain(), 'lotse.world');
  };

  /**
   * The module the pilot opened whose window the frame has not reported
   * yet: a window opens in front when it arrives, so a raise that is sent
   * before then would be taken back.
   */
  let arriving: string | undefined;
  /** The pilot's hands on the desk: the same window ops a press sends. */
  const host: PilotHost = {
    world,
    // The frame has said what it holds and drawn its first view.
    ready: () => engine.state.nav !== undefined && engine.state.painted,
    has: (module) => live().some((item) => item.id === module),
    open: (module, zone, arranged) => {
      // The pilot works where the person can see it, never behind a view.
      if (!isLive(active())) remember(module);
      if (!desk()) {
        engine.show(module);
        return;
      }
      const mark = marks()[module];
      const trace = tracker.start(module, {
        mark,
        newWindow: false,
        from: 'process',
      });
      engine.window(
        { op: 'open', viewId: module, from: launcherBox(module) },
        { trace }
      );
      arriving = module;
      waiter.wait(module, () => {
        if (arriving === module) arriving = undefined;
      });
      // The desk itself decides, not the page: the launcher and an open
      // panel take their share of the page's width.
      if (!zone || !halves()) return;
      waiter.wait(module, (win) => {
        // A window that opened into its free half is there already.
        if (win.snap === zone) return;
        watch.expectSnap(win.pane, zone, Date.now());
        engine.window({ op: 'snap', pane: win.pane, zone });
        arranged();
      });
    },
    focus: (module) => {
      if (!desk()) {
        engine.show(module);
        return;
      }
      const raise = () => {
        const win = windowOf(engine.windows(), module);
        if (win) engine.window({ op: 'focus', pane: win.pane });
      };
      if (arriving) waiter.wait(arriving, raise);
      else raise();
    },
    undo: (times) => {
      for (let step = 0; step < times; step += 1) engine.window({ op: 'undo' });
    },
    redo: (times) => {
      for (let step = 0; step < times; step += 1) engine.window({ op: 'redo' });
    },
  };
  const pilot = createPilot({
    host,
    watching: state.watching,
    onWatching: (watching) => save({ watching }),
    onDone: (task) => {
      const next = [{ plan: task.plan, at: task.startedAt }, ...log()].slice(
        0,
        LOG_KEEP
      );
      setLog(next);
      save({ log: next });
    },
  });
  /** The log of earlier sessions: what this session's tasks do not show. */
  const earlier = () =>
    log().filter(
      (entry) =>
        !pilot
          .tasks()
          .some(
            (task) => task.plan === entry.plan && task.startedAt === entry.at
          )
    );

  const panelOpen = () => (phone() ? sheet() : panel());
  const togglePanel = () => {
    if (phone()) {
      setSheet(!sheet());
      return;
    }
    setPanel(!panel());
    save({ panel: panel() });
  };
  const closePanel = () => {
    if (phone()) setSheet(false);
    else {
      setPanel(false);
      save({ panel: false });
    }
  };

  /** The pilot's cursor label: on the window it works in, while it is watched. */
  const cursor = createMemo(() => {
    if (!desk() || shownView() !== undefined || !pilot.watching())
      return undefined;
    return cursorPlace(
      engine.windows(),
      targetModule(runningTask(pilot.tasks())),
      deskSize()
    );
  });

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
  const onWindows = (report: VariantWindowsMessage) => {
    engine.windowsReport(report);
    // The frame has one undo stack over everyone's moves: once the person
    // arranges a window, the pilot's earlier moves can no longer be taken
    // back on their own.
    if (watch.report(engine.windows(), Date.now())) pilot.userArranged();
    setDockOrder(mergeOrder(dockOrder(), engine.windows()));
    tracker.report(engine.windows());
    waiter.report(engine.windows());
  };
  const onFrameKey = (key: VariantKey) => {
    if (key.key === 'tab') {
      const id = idAt(key.n, groups());
      if (id) open(id);
    } else if (key.key === 'focus') {
      togglePanel();
    } else if (key.key === 'escape' && !isLive(active())) {
      remember(engine.at());
    }
  };
  const onReload = () => {
    engine.reload();
    if (isLive(active())) engine.show(active());
  };

  onMount(() => {
    // The page's writes reach the frame, and the frame's reach the page.
    const bridge = startVariantBridge(getDemoStore());
    onCleanup(() => bridge.stop());
    onCleanup(bridge.onApplied(refresh));
    fireAndForget(readAgain(), 'lotse.world');

    const measure = () => {
      if (!deskHost) return;
      setDeskSize({
        width: deskHost.clientWidth,
        height: deskHost.clientHeight,
      });
    };
    measure();
    if (typeof ResizeObserver === 'function' && deskHost) {
      const observer = new ResizeObserver(measure);
      observer.observe(deskHost);
      onCleanup(() => observer.disconnect());
    }
    const onResize = () => {
      const wasPhone = phone();
      setWidth(window.innerWidth);
      if (phone() === wasPhone) return;
      // Once per crossing: a new frame in the other layout.
      const tab = isLive(active()) ? active() : engine.at();
      engine.restart(phone(), tab, moduleRoute(tab));
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (typingIn(event)) return;
      if (altPress(event) && !event.shiftKey && event.code === 'KeyK') {
        event.preventDefault();
        commandInput?.focus();
        return;
      }
      if (altPress(event) && !event.shiftKey && event.code === 'KeyF') {
        event.preventDefault();
        togglePanel();
        return;
      }
      if (event.key === 'Escape' && phone() && sheet()) {
        setSheet(false);
        return;
      }
      const n = altDigit(event);
      const id = n === undefined ? undefined : idAt(n, groups());
      if (!id) return;
      event.preventDefault();
      open(id);
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onKeyDown);
    onCleanup(() => {
      pilot.dispose();
      waiter.clear();
      engine.dispose();
      tracker.dispose();
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
    });
  });

  /** The launcher entry in front. */
  const current = () => {
    if (desk() && isLive(active())) return frontModule();
    return active();
  };

  /** Shows a line about the last command for a few seconds. */
  const say = (text: string) => {
    clearTimeout(statusTimer);
    setStatus(text);
    statusTimer = setTimeout(() => setStatus(undefined), STATUS_MS);
  };
  onCleanup(() => clearTimeout(statusTimer));

  const toolContext = createMemo(() => ({
    desk: desk(),
    covered: shownView() !== undefined,
    windows: engine.windows(),
    halves: halves(),
    overview: engine.state.windows?.overview === true,
    desktop: engine.state.windows?.desktop === true,
  }));
  const tools = createMemo(() => toolStates(toolContext()));
  const dock = createMemo(() => dockItems(dockOrder(), engine.windows()));

  /** A dock press, as a task bar does it: restore, minimize the front, or raise. */
  const onDockWindow = (item: DockItem, button: HTMLElement) => {
    // The person works where they can see the window, never behind a view.
    if (!isLive(active())) {
      remember(item.id && isLive(item.id) ? item.id : engine.at());
    }
    engine.window({
      op: dockAction(item.state),
      pane: item.pane,
      from: boxOf(button),
    });
  };

  /** Runs a window tool; false when it cannot run now. */
  const runTool = (tool: ToolId): boolean => {
    if (!tools()[tool].enabled) return false;
    const { overview, desktop } = toolContext();
    if (tool === 'overview') {
      engine.window({ op: 'overview', on: !overview });
    } else if (tool === 'desktop') {
      engine.window({ op: 'desktop', on: !desktop });
    } else if (tool === 'tidy') {
      // The person's own arrangement goes on the frame's one undo stack,
      // over the pilot's: the pilot can no longer take its own back alone.
      pilot.userArranged();
      engine.window({ op: 'arrange', mode: 'tile' });
    } else {
      const front = frontWindow(engine.windows());
      if (!front) return false;
      pilot.userArranged();
      engine.window({ op: 'snap', pane: front.pane, zone: tool });
    }
    return true;
  };

  const labelOf = (id: string): string => {
    const view = nativeView(id);
    return view ? t(view.nameKey) : moduleMeta(id).label();
  };
  const commandEntries = (): CommandEntry[] =>
    groups().flatMap((group) =>
      group.ids.map((id) => ({ id, labels: [labelOf(id)] }))
    );
  const openPanel = () => {
    if (phone()) {
      setSheet(true);
      return;
    }
    setPanel(true);
    save({ panel: true });
  };

  /** What the toolbar's command field was sent. */
  const runCommand = (text: string) => {
    const command: Command = resolveCommand(text, commandEntries());
    if (command.kind === 'none') {
      engine.command('search');
    } else if (command.kind === 'search') {
      engine.command('search');
      say(t('demoVariants.lotseCmdUnknown', { text: command.text }));
    } else if (command.kind === 'open') {
      open(command.id);
      say(t('demoVariants.lotseCmdOpened', { name: labelOf(command.id) }));
    } else if (command.kind === 'pilot') {
      openPanel();
      say(
        t('demoVariants.lotseCmdRan', { what: t('demoVariants.lotsePilot') })
      );
    } else if (command.kind === 'plan') {
      pilot.run(command.plan);
      say(
        t('demoVariants.lotseCmdPilot', {
          name: persona().name,
          task: t(command.plan.titleKey),
        })
      );
    } else if (phone()) {
      say(t('demoVariants.lotseCmdPhone'));
    } else if (runTool(command.tool)) {
      say(
        t('demoVariants.lotseCmdRan', {
          what: toolLabel(command.tool, { enabled: true }),
        })
      );
    } else {
      say(toolLabel(command.tool, tools()[command.tool]));
    }
  };

  const runPrompt = (text: string): boolean => {
    const plan = planForPrompt(text);
    if (!plan) return false;
    pilot.run(plan);
    return true;
  };

  const panelView = () => (
    <PilotPanel
      persona={persona()}
      tasks={pilot.tasks()}
      watching={pilot.watching()}
      phone={phone()}
      onWatching={pilot.setWatching}
      onPlan={pilot.run}
      onPrompt={runPrompt}
      onClose={closePanel}
    />
  );

  return (
    <KitRoot
      variant={props.variant}
      kit={props.kit}
      layout={props.layout}
      width={width()}
      theme={theme()}
      class="lo-root"
      data-panel={!phone() && panel() ? '' : undefined}
      data-demo-trigger-hidden=""
      style={kitBrandTokens(brand.brand(), OWN_LOOK)}
    >
      <Launcher
        groups={phone() ? phoneGroups() : groups()}
        active={current()}
        nav={engine.state.nav}
        marks={marks()}
        phone={phone()}
        brandName={brand.name() ?? t('demoVariants.lotseName')}
        onOpen={open}
        onPreload={engine.preload}
        onSearch={() => engine.command('search')}
        onCreate={() => engine.command('create')}
        panelOpen={panelOpen()}
        onTogglePanel={togglePanel}
        onExit={props.onExit}
      />
      <div class="lo-center">
        <main class="lo-main" aria-label={t('demoVariants.lotseWorkspace')}>
          <div
            class="lo-frame-host"
            ref={deskHost}
            data-desk={desk() ? '' : undefined}
            inert={shownView() !== undefined}
          >
            {/* A new start (the phone width crossed) loads a new frame here. */}
            <Show when={engine.start()} keyed>
              {(start) => (
                <LiveFrame
                  kit={props.kit}
                  spanPrefix="lotse"
                  class="lo-frame"
                  name={t('demoVariants.lotseWorkspace')}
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
            <div class="lo-poster" role="status">
              {t('demoVariants.lotseLoading', {
                name: moduleMeta(engine.at()).label(),
              })}
            </div>
          </Show>
          <Show when={cursor()}>
            {(place) => (
              <div
                class="lo-cursor"
                data-kit-pilot-cursor=""
                aria-hidden="true"
                style={{
                  transform: `translate(${place().left}px, ${place().top}px)`,
                }}
              >
                <svg class="lo-cursor-arrow" viewBox="0 0 16 16">
                  <path d="M2 1.5 13 7l-4.6 1.6L6.6 13z" />
                </svg>
                <span class="lo-cursor-label">{assistantLabel(persona())}</span>
              </div>
            )}
          </Show>
          <Show when={shownView()}>
            {(id) => (
              <section class="lo-view" data-kit-view={id()}>
                <TodayView
                  backend={backend}
                  revision={revision}
                  changed={refresh}
                  world={world}
                />
              </section>
            )}
          </Show>
        </main>
        <Show when={!phone() && activity()}>
          <Timeline
            id={STRIP_ID}
            tasks={pilot.tasks()}
            earlier={earlier()}
            onUndo={pilot.undo}
            onRedo={pilot.redo}
          />
        </Show>
        <Toolbar
          phone={phone()}
          items={dock()}
          labelOf={labelOf}
          tools={tools()}
          pressed={{
            overview: toolContext().overview,
            desktop: toolContext().desktop,
          }}
          activityOpen={activity()}
          activityId={STRIP_ID}
          status={status()}
          inputRef={(input) => {
            commandInput = input;
          }}
          onActivity={() => setActivity(!activity())}
          onWindow={onDockWindow}
          onTool={runTool}
          onCommand={runCommand}
        />
      </div>
      <Show when={!phone() && panel()}>{panelView()}</Show>
      <Show when={phone() && sheet()}>
        <div class="lo-sheet">{panelView()}</div>
      </Show>
    </KitRoot>
  );
}
