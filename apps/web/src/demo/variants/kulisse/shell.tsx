/**
 * Kulisse: a UI kit over Macro (see README.md), a calm single stage. Its own
 * launcher (a dock) beside one live frame of the real Macro app, driven by
 * `createFrameEngine`.
 *
 * On desktop and tablet Macro's panes are the windows of a see-through desk
 * (`?demo-layout=float`). With the stage on, one window (or two side by side
 * as a pair) fills the centre and every other window waits as a card in the
 * strip at the side; the page keeps that order as a deck (`stage.ts`) and
 * turns it into window ops. With the stage off the windows float freely.
 * Phones get the frame in Macro's phone layout and a bottom bar.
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
import { match } from 'ts-pattern';
import { getDemoStore } from '../../store/current';
import { themeRequest } from '../../studio/engine/theme-request';
import { startVariantBridge } from '../frame-env';
import {
  VARIANT_VIEW,
  type VariantKey,
  type VariantNavMessage,
  type VariantRect,
  type VariantWindowKey,
  type VariantWindowOp,
  type VariantWindowsMessage,
  type VariantWindowTrace,
} from '../frame-messages';
import { kitBrandTokens, useKitBrand } from '../kit/brand';
import { type DeskLayout, deskRoute } from '../kit/desk-layout';
import { dragPolicy } from '../kit/float/geometry';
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
import { inKitChrome, type KulisseKey, kulisseKeyOf } from './keys';
import { Landscape } from './landscape';
import { Launcher } from './launcher';
import {
  cardsOf,
  type Deck,
  deckFromSaved,
  EMPTY_DECK,
  endStageOps,
  goBack,
  groupKey,
  groupShown,
  pairFront,
  paneForModule,
  planStage,
  type SavedDeck,
  sameDeck,
  savedDeck,
  savedIds,
  splitCard,
  splitFront,
  stageKeyDeck,
  stageTitles,
  swapFront,
  syncDeck,
} from './stage';
import { type KulisseState, kitStore, SCHEMA } from './state';
import { Strip } from './strip';
import { Tip, type TipInfo } from './tip';
import { Topline } from './topline';
import './kulisse.css';

/** A Macro module's own route. */
function moduleRoute(id: string): string {
  return navItemOf(id)?.href ?? `/${id}`;
}

/** The address a frame starts at to hold these modules, one pane each. */
export function deckStartRoute(ids: readonly string[]): string | undefined {
  const layout: DeskLayout = {
    windows: ids.map((id) => ({ id, state: 'normal', snap: 'none' })),
    order: ids.map((_, index) => index),
    focused: 0,
  };
  return deskRoute(layout, moduleRoute);
}

/** Reports that change nothing but geometry wait this long before a check. */
export const PLAN_DEBOUNCE_MS = 140;

/** After the page sent window ops, the frame's reports do not steer the deck. */
export const FOLLOW_LOCK_MS = 180;

/** The same ops are sent at most this often in a row without a change. */
export const PLAN_REPEAT_LIMIT = 4;

/** A key of the page or of the frame, as the shell handles it. */
type ShellKey = KulisseKey | { key: 'focus' } | { key: 'cycle-end' };

export function KulisseShell(props: KitShellProps) {
  const storage = browserStorage();
  const saved = kitStore.load(storage);
  const [width, setWidth] = createSignal(window.innerWidth);
  const phone = () => width() <= KIT_PHONE_MAX_WIDTH;
  /** What the kit shows: a Macro module, or one of its own views. */
  const [active, setActive] = createSignal(saved.active);
  const [stageOn, setStageOn] = createSignal(saved.stage);
  const [hideDock, setHideDock] = createSignal(saved.hideDock);
  const [deck, setDeck] = createSignal<Deck>(EMPTY_DECK);
  const [dragKey, setDragKey] = createSignal<string>();
  const [tip, setTip] = createSignal<TipInfo>();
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
  const brand = useKitBrand({ follow: () => saved.followBrand, theme });

  /** The windows the last visit left, to put back over the first frame. */
  const startIds = untrack(phone) ? [] : savedIds(saved.deck);
  const startAt = startIds[0] ?? (isLive(saved.active) ? saved.active : 'home');
  const engine = createFrameEngine({
    spanPrefix: 'kulisse',
    startAt,
    route: deckStartRoute(startIds) ?? moduleRoute(startAt),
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
  /** Whether the page is wide enough for two windows side by side. */
  const canPair = () => dragPolicy(width()) !== 'none';
  const tracker = createWindowOpenTracker('kulisse');
  const marks = createMemo(() => windowMarks(engine.windows()));
  const cards = createMemo(() => cardsOf(deck(), engine.windows()));
  const titles = createMemo(() => stageTitles(deck(), engine.windows()));
  let deskHost: HTMLDivElement | undefined;

  /** What was last written, to write only a change. */
  let current: KulisseState = {
    schema: SCHEMA,
    active: saved.active,
    followBrand: saved.followBrand,
    stage: saved.stage,
    hideDock: saved.hideDock,
    deck: saved.deck,
  };
  let lastWritten = '';
  const persist = () => {
    const windows = engine.windows();
    const stageDeck: SavedDeck =
      desk() && windows.length > 0 && !restoring()
        ? savedDeck(deck(), windows)
        : current.deck;
    current = {
      ...current,
      active: active(),
      stage: stageOn(),
      hideDock: hideDock(),
      deck: stageDeck,
    };
    const text = JSON.stringify(current);
    if (text === lastWritten) return;
    lastWritten = text;
    kitStore.save(storage, current);
  };

  /** A saved deck not yet put over the panes the frame started with. */
  let restorePending: SavedDeck | undefined =
    startIds.length > 0 ? saved.deck : undefined;
  const restoring = () => restorePending !== undefined;
  let frontWasShown = false;
  let lockUntil = 0;
  let lastPlan = '';
  let repeats = 0;
  let paneKey = '';
  let planTimer: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => clearTimeout(planTimer));

  /** A box in the frame's pixels, which a window flies from or to. */
  const boxIn = (
    element: Element | null | undefined
  ): VariantRect | undefined => {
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
    boxIn(document.querySelector(`[data-kit-launch="${id}"]`));
  const cardOfPane = (pane: string): Element | undefined =>
    [...document.querySelectorAll('[data-kit-card]')].find((element) =>
      (element.getAttribute('data-panes') ?? '').split(' ').includes(pane)
    );
  const cardBox = (pane: string) =>
    boxIn(cardOfPane(pane) ?? document.querySelector('.ku-strip'));
  const moduleOfPane = (pane: string | undefined) =>
    engine.windows().find((win) => win.pane === pane)?.viewId;
  const frontModule = () => {
    const front = [...engine.windows()]
      .reverse()
      .find((win) => win.state !== 'min');
    return front?.viewId ?? front?.native;
  };

  const remember = (id: string) => {
    setActive(id);
    persist();
  };

  /** Sends the ops that make the frame show the deck. */
  const runPlan = (
    boxes?: ReadonlyMap<string, VariantRect>,
    trace?: VariantWindowTrace
  ) => {
    clearTimeout(planTimer);
    const report = engine.state.windows;
    if (!desk() || !stageOn() || !report || restoring()) return;
    const ops = planStage(deck(), engine.windows(), {
      canPair: canPair(),
      from: (pane) => boxes?.get(pane) ?? cardBox(pane),
      overview: report.overview,
      desktop: report.desktop === true,
    });
    if (ops.length === 0) {
      lastPlan = '';
      repeats = 0;
      return;
    }
    const signature = ops
      .map((op) => ('pane' in op ? `${op.op}:${op.pane}` : op.op))
      .join(',');
    if (signature === lastPlan) {
      repeats += 1;
      if (repeats >= PLAN_REPEAT_LIMIT) return;
    } else {
      lastPlan = signature;
      repeats = 0;
    }
    lockUntil = performance.now() + FOLLOW_LOCK_MS;
    ops.forEach((op: VariantWindowOp, index) =>
      engine.window(op, index === 0 && trace ? { trace } : undefined)
    );
  };

  /** A change the user made: a new deck, shown at once. */
  const commit = (
    next: Deck,
    boxes?: ReadonlyMap<string, VariantRect>,
    trace?: VariantWindowTrace
  ) => {
    if (sameDeck(next, deck())) return;
    setDeck(next);
    // The new front has not been seen shown yet: a report that still has it
    // minimized is the frame catching up, not a minimize from outside.
    frontWasShown = false;
    lastPlan = '';
    repeats = 0;
    runPlan(boxes, trace);
    const front = moduleOfPane(next.front[0]);
    if (front) setActive(front);
    persist();
  };

  /** The frame's windows to the deck, then the deck to the frame. */
  const reconcile = () => {
    const report = engine.state.windows;
    if (!report || !desk()) return;
    const wins = report.windows;
    let next = deck();
    if (restorePending) {
      const restored = deckFromSaved(
        restorePending,
        wins.map((win) => win.pane)
      );
      if (restored) next = restored;
      else if (!engine.state.ready) return;
      restorePending = undefined;
    }
    next = syncDeck(next, wins, {
      follow: performance.now() >= lockUntil,
      frontWasShown,
    });
    frontWasShown = groupShown(next.front, wins);
    const changed = !sameDeck(next, deck());
    if (changed) setDeck(next);
    const panes = wins.map((win) => win.pane).join(',');
    const structural = changed || panes !== paneKey;
    paneKey = panes;
    const front = moduleOfPane(next.front[0]);
    if (changed && front) setActive(front);
    persist();
    if (!stageOn()) return;
    if (structural) runPlan();
    else {
      clearTimeout(planTimer);
      planTimer = setTimeout(() => runPlan(), PLAN_DEBOUNCE_MS);
    }
  };

  /** Turns the stage on (windows tidy to the centre and the side) or off. */
  const setStage = (on: boolean) => {
    if (on === stageOn()) return;
    if (!on && desk())
      for (const op of endStageOps(engine.windows())) engine.window(op);
    setStageOn(on);
    lastPlan = '';
    repeats = 0;
    persist();
    if (on) runPlan();
  };
  const toggleDock = () => {
    setHideDock(!hideDock());
    persist();
  };

  /** A press on a window already on the stage: home, or focus its half. */
  const pressOnStage = (id: string, pane: string) => {
    const win = engine.windows().find((each) => each.pane === pane);
    if (win?.active && win.state !== 'min') {
      engine.send({ type: VARIANT_VIEW, viewId: id });
      return;
    }
    const trace = tracker.start(id, {
      mark: marks()[id],
      newWindow: false,
      from: 'launcher',
    });
    engine.window({ op: 'focus', pane }, { trace });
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
      const pane =
        stageOn() && !newWindow
          ? paneForModule(deck(), engine.windows(), id)
          : undefined;
      if (pane && deck().front.includes(pane)) {
        pressOnStage(id, pane);
        return;
      }
      if (pane) {
        // It waits at the side: it swaps with the window on the stage.
        const key = deck().strip.find((group) => group.includes(pane));
        const box = launcherBox(id);
        const boxes = new Map<string, VariantRect>();
        if (box) for (const each of deck().front) boxes.set(each, box);
        const trace = tracker.start(id, {
          mark: marks()[id],
          newWindow: false,
          from: 'launcher',
        });
        if (key) commit(swapFront(deck(), groupKey(key)), boxes, trace);
        return;
      }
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

  /** The boxes a card's windows and the stage's fly through together. */
  const swapBoxes = (key: string, element: Element) => {
    const box = boxIn(element);
    const boxes = new Map<string, VariantRect>();
    if (!box) return boxes;
    for (const pane of deck().front) boxes.set(pane, box);
    const group = deck().strip.find((each) => groupKey(each) === key);
    for (const pane of group ?? []) boxes.set(pane, box);
    return boxes;
  };
  const swapCard = (key: string, element: Element) =>
    commit(swapFront(deck(), key), swapBoxes(key, element));
  const pairCard = (key: string) => {
    const element = document.querySelector(`[data-kit-card="${key}"]`);
    const boxes = element ? swapBoxes(key, element) : undefined;
    commit(canPair() ? pairFront(deck(), key) : swapFront(deck(), key), boxes);
  };
  const closePanes = (panes: string[]) => {
    for (const pane of panes) engine.window({ op: 'close', pane });
  };
  const dropOnStage = () => {
    const key = dragKey();
    setDragKey(undefined);
    if (key) pairCard(key);
  };

  const closeFront = () => {
    const front = deck().front;
    const pane =
      engine.windows().find((win) => win.active && front.includes(win.pane))
        ?.pane ?? front[0];
    if (pane) engine.window({ op: 'close', pane });
  };
  const stageWindowKey = (key: VariantWindowKey) =>
    match(key)
      .with({ key: 'close' }, closeFront)
      .with({ key: 'desktop' }, () => setStage(false))
      .with({ key: 'overview' }, () => undefined)
      .otherwise(() => {
        const next = stageKeyDeck(key, deck(), canPair());
        if (next) commit(next);
      });
  const freeWindowKey = (key: VariantWindowKey) => {
    const byDepth = [...engine.windows()].reverse();
    const front = byDepth.find((win) => win.state !== 'min');
    const pane = front?.pane;
    match(key)
      .with({ key: 'cycle' }, (each) => {
        const target = each.back ? byDepth.at(-1) : byDepth[1];
        if (target) engine.window({ op: 'focus', pane: target.pane });
      })
      .with({ key: 'minimize' }, () => {
        if (pane) engine.window({ op: 'minimize', pane });
      })
      .with({ key: 'close' }, () => {
        if (pane) engine.window({ op: 'close', pane });
      })
      .with({ key: 'snap' }, (each) => {
        if (!pane) return;
        if (each.dir === 'up') engine.window({ op: 'maximize', pane });
        else if (each.dir === 'down') engine.window({ op: 'restore', pane });
        else engine.window({ op: 'snap', pane, zone: each.dir });
      })
      .with({ key: 'overview' }, () =>
        engine.window({
          op: 'overview',
          on: engine.state.windows?.overview !== true,
        })
      )
      .with({ key: 'desktop' }, () => setStage(true))
      .exhaustive();
  };
  const windowKey = (key: VariantWindowKey) => {
    if (!desk()) return;
    if (stageOn()) stageWindowKey(key);
    else freeWindowKey(key);
  };

  /** Escape: cancel a drag, else go back to the window before. */
  const onEscape = () => {
    if (dragKey()) {
      setDragKey(undefined);
      return;
    }
    if (desk() && stageOn()) commit(goBack(deck()));
    else if (!isLive(active())) remember(engine.at());
  };
  const handleKey = (key: ShellKey) =>
    match(key)
      .with({ key: 'escape' }, onEscape)
      .with({ key: 'tab' }, (each) => {
        const id = idAt(each.n, groups());
        if (id) open(id);
      })
      .with({ key: 'focus' }, { key: 'cycle-end' }, () => undefined)
      .otherwise((each) => windowKey(each));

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
    tracker.report(engine.windows());
    reconcile();
  };
  /** Escape in the frame is Macro's own (a menu, a dialog): never the stage's. */
  const onFrameKey = (key: VariantKey) => {
    if (key.key === 'escape') return;
    handleKey(key);
  };
  const onReload = () => {
    engine.reload();
    if (desk()) {
      setDeck(EMPTY_DECK);
      frontWasShown = false;
      restorePending = current.deck.front.length > 0 ? current.deck : undefined;
    }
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
      // Once per crossing: a new frame in the other layout.
      const tab = isLive(active()) ? active() : engine.at();
      const ids = phone() ? [] : savedIds(current.deck);
      setDeck(EMPTY_DECK);
      frontWasShown = false;
      restorePending = ids.length > 0 ? current.deck : undefined;
      engine.restart(phone(), tab, moduleRoute(tab), deckStartRoute(ids));
    };
    const onKeyDown = (event: KeyboardEvent) => {
      const key = kulisseKeyOf(event, { windows: desk() });
      if (!key) return;
      if (key.key === 'escape') {
        // Only the kit's own chrome answers Escape, never Macro's content.
        if (!inKitChrome(event)) return;
      } else event.preventDefault();
      handleKey(key);
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onKeyDown);
    onCleanup(() => {
      engine.dispose();
      tracker.dispose();
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
    });
  });

  /** The launcher entry in front. */
  const current_ = () => {
    if (desk() && isLive(active())) return frontModule();
    return active();
  };
  const stageShown = () => desk() && stageOn();

  return (
    <KitRoot
      variant={props.variant}
      kit={props.kit}
      layout={props.layout}
      width={width()}
      theme={theme()}
      class={stageShown() ? 'ku-root ku-stage' : 'ku-root'}
      data-dock={hideDock() ? 'auto' : 'pinned'}
      data-demo-trigger-hidden=""
      style={kitBrandTokens(brand.brand(), OWN_LOOK)}
    >
      <Landscape />
      <Show when={!phone()}>
        <Topline
          brandName={brand.name() ?? t('demoVariants.panelKulisse')}
          titles={titles()}
          pair={deck().front.length > 1}
          stage={stageShown()}
          hideDock={hideDock()}
          onSplit={() => commit(splitFront(deck()))}
          onToggleStage={() => setStage(!stageOn())}
          onToggleDock={toggleDock}
          onExit={props.onExit}
        />
      </Show>
      <Show when={stageShown()}>
        <div class="ku-plate" aria-hidden="true" />
        <Strip
          cards={cards()}
          nav={engine.state.nav}
          canPair={canPair()}
          onSwap={swapCard}
          onPair={pairCard}
          onSplit={(key) => commit(splitCard(deck(), key))}
          onClose={closePanes}
          onDragStart={setDragKey}
          onDragEnd={() => setDragKey(undefined)}
          onTip={setTip}
        />
      </Show>
      <main class="ku-main" aria-label={t('demoVariants.kulisseWorkspace')}>
        <div
          class="ku-frame-host"
          ref={deskHost}
          data-desk={desk() ? '' : undefined}
        >
          {/* A new start (the phone width crossed) loads a new frame here. */}
          <Show when={engine.start()} keyed>
            {(start) => (
              <LiveFrame
                kit={props.kit}
                spanPrefix="kulisse"
                class="ku-frame"
                name={t('demoVariants.kulisseWorkspace')}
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
          <div class="ku-poster" role="status">
            {t('demoVariants.kulisseLoading', {
              name: moduleMeta(engine.at()).label(),
            })}
          </div>
        </Show>
      </main>
      <Show when={stageShown() && dragKey()}>
        <div
          class="ku-drop"
          data-kit-drop=""
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            dropOnStage();
          }}
        >
          <span class="ku-drop-label">{t('demoVariants.kulisseDrop')}</span>
        </div>
      </Show>
      <Launcher
        groups={phone() ? phoneGroups() : groups()}
        active={current_()}
        nav={engine.state.nav}
        marks={marks()}
        phone={phone()}
        hideDock={hideDock()}
        onOpen={open}
        onPreload={engine.preload}
        onSearch={() => engine.command('search')}
        onCreate={() => engine.command('create')}
        onExit={props.onExit}
        onTip={setTip}
      />
      <Tip tip={tip()} />
    </KitRoot>
  );
}
