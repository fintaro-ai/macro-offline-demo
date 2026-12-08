/**
 * Macro's split panes as floating windows, inside a chromeless variant frame
 * loaded with `?demo-layout=float` (`demoFrameFloating`). `SplitLayout.tsx`
 * renders this in place of `TiledSplits`, with the same props and the same
 * children: one keyed `<For>` of absolutely placed `[data-split-pane]`
 * wrappers, so raising, moving, minimizing or maximizing a window never
 * moves its pane to another parent and remounts it.
 *
 * - Macro's split manager owns which windows exist and what they show; the
 *   arrangement (box, state, stacking) is `float-store.ts`'s, keyed by pane.
 * - It reports an unbounded area, so Macro always has room for another
 *   split: a new pane (a Shift-click, `VARIANT_VIEW` with `split`, an
 *   `open` op) is a new window, cascaded from the one in front.
 * - A press anywhere in a window raises it and makes its split active;
 *   Macro activating a split (keyboard, a new pane, dedupe) raises its
 *   window, and restores it when minimized.
 * - A minimized window stays mounted, hidden and inert, under
 *   `PaneHiddenContext`, so its views hold their live updates as parked
 *   panes do.
 * - The frame is see-through with the page's colour scheme
 *   (`frame-surface.ts`), and the page drives the windows over
 *   `VARIANT_WINDOW` / `VARIANT_WINDOWS` (`float-bridge.ts`).
 */
import {
  formatPanePath,
  type PaneId,
  useSplitRouter,
} from '@app/lib/split-router';
import { sidebarContent } from '@components/app/app-sidebar/sidebar';
import { SplitLayoutContext } from '@components/app/split-layout/context';
import { paneOf, splitOf } from '@components/app/split-layout/split-ids';
import type { TiledSplitsProps } from '@components/app/split-layout/TiledSplits';
import { PaneHiddenContext } from '@core/context/pane-visibility';
import { fireAndForget } from '@core/util/fireAndForget';
import { createElementSize } from '@solid-primitives/resize-observer';
import {
  type Accessor,
  createEffect,
  createMemo,
  createSignal,
  For,
  type JSX,
  on,
  onCleanup,
  untrack,
  useContext,
} from 'solid-js';
import { demoDriveSearch } from '../../../drive-types';
import { VARIANT_FRAME_PARAM } from '../../frame-env';
import { VARIANT_LOCATION, type VariantWindowInfo } from '../../frame-messages';
import {
  createWindowsReporter,
  type FloatActions,
  listenForWindowOps,
  moduleOfContent,
  navItemOf,
  postToPage,
} from './float-bridge';
import { FloatChrome } from './float-chrome';
import {
  arrange,
  depthOf,
  EMPTY_FLOAT,
  type FloatState,
  frontPane,
  maximize,
  minimize,
  raise,
  reconcile,
  restore,
  setOverview,
  show,
  snap,
  toggleMaximize,
} from './float-store';
import { installFrameSurface } from './frame-surface';
import { type Rect, type Size, toFraction } from './geometry';
import './float.css';

/**
 * The area reported to Macro: large enough that every new split fits, so
 * Shift-clicks and `open` ops make windows instead of replacing a pane.
 */
const UNBOUNDED_AREA = 1_000_000;

const sameSize = (a: Size, b: Size) =>
  a.width === b.width && a.height === b.height;

const rectStyle = (rect: Rect, z: number): JSX.CSSProperties => ({
  left: `${rect.left}px`,
  top: `${rect.top}px`,
  width: `${rect.width}px`,
  height: `${rect.height}px`,
  'z-index': String(z + 1),
});

/** The kit whose frame this is (`?demo-variant-frame=<kit>`). */
function frameKit(): string {
  return new URLSearchParams(location.search).get(VARIANT_FRAME_PARAM) ?? '';
}

export type FloatingSplitsProps = TiledSplitsProps & {
  /**
   * Whether this desk's layer is the one shown (desktop tabs park the
   * others). Only the live desk drives the frame surface and talks to the
   * page; a parked one keeps its windows mounted. Live when left out.
   */
  live?: Accessor<boolean>;
};

export default function FloatingSplits(props: FloatingSplitsProps) {
  const live = () => props.live?.() ?? true;
  const manager = useContext(SplitLayoutContext)?.manager;
  const router = useSplitRouter();
  const [root, setRoot] = createSignal<HTMLDivElement>();
  const size = createElementSize(root);
  const desk = createMemo<Size>(
    () => ({ width: size.width ?? 0, height: size.height ?? 0 }),
    { width: 0, height: 0 },
    { equals: sameSize }
  );
  const [float, setFloat] = createSignal<FloatState>(EMPTY_FLOAT);

  createEffect(() =>
    props.onArea({
      width: UNBOUNDED_AREA,
      height: UNBOUNDED_AREA,
      gutter: props.gutter,
    })
  );

  createEffect(() => {
    const element = root();
    if (!element || !live()) return;
    onCleanup(installFrameSurface(element, frameKit()));
  });

  // Macro's panes and the desk are the outside world here: follow them.
  createEffect(
    on([() => props.panes(), desk], ([panes, area]) => {
      if (area.width <= 0 || area.height <= 0) return;
      setFloat((state) => reconcile(state, panes.map(String), area));
    })
  );

  const activePane = () => {
    const id = manager?.activeSplitId();
    return id === undefined ? undefined : String(paneOf(id));
  };
  // Macro activated a split (keyboard, a new pane, an open it deduped):
  // its window comes to the front, out of the launcher if minimized.
  createEffect(
    on(activePane, (pane) => {
      if (!pane) return;
      setFloat((state) => show(state, pane, untrack(desk)));
    })
  );

  const activate = (pane: string) => {
    setFloat((state) => raise(state, pane));
    manager?.activateSplit(splitOf(pane as PaneId));
  };
  /** After the active window went away or down, the next one takes focus. */
  const activateFront = (state: FloatState) => {
    const front = frontPane(state);
    if (front) manager?.activateSplit(splitOf(front as PaneId));
  };
  const update = (change: (state: FloatState, area: Size) => FloatState) =>
    setFloat((state) => change(state, untrack(desk)));

  const actions: FloatActions = {
    open: (viewId, newWindow) => {
      const own = untrack(snapshot).windows.find(
        (win) => win.viewId === viewId
      );
      if (own && !newWindow) {
        update((state, area) => show(state, own.pane, area));
        activate(own.pane);
        return;
      }
      const item = navItemOf(viewId);
      if (!item || !manager) return;
      manager.openWithSplit(sidebarContent(item.id, item.params), {
        preferNewSplit: true,
        replaceWhenFull: false,
        allowDuplicate: newWindow,
        search: demoDriveSearch(item.id),
        mergeHistory: false,
        referredFrom: 'sidebar',
      });
    },
    route: (path, newWindow) => {
      const pane = activePane();
      const target =
        newWindow || !pane
          ? { newPane: true as const, source: pane as PaneId | undefined }
          : { pane: pane as PaneId };
      fireAndForget(router.open(path, target), 'kit.float.route');
    },
    focus: (pane) => {
      update((state, area) => show(state, pane, area));
      activate(pane);
    },
    minimize: (pane) => {
      const wasActive = activePane() === pane;
      update((state) => minimize(state, pane));
      if (wasActive) activateFront(untrack(float));
    },
    restore: (pane) => {
      update((state, area) => restore(state, pane, area));
      activate(pane);
    },
    maximize: (pane) => {
      update((state, area) => maximize(state, pane, area));
      activate(pane);
    },
    close: (pane) => {
      if (!canClose()) return;
      manager?.getSplit(splitOf(pane as PaneId))?.close();
    },
    snap: (pane, zone) => {
      update((state, area) => snap(state, pane, zone, area));
      activate(pane);
    },
    overview: (on) => update((state) => setOverview(state, on)),
    arrange: (mode) => update((state, area) => arrange(state, mode, area)),
  };

  const canClose = () => (manager?.getVisibleSplitCount() ?? 0) > 1;

  // The module each pane shows, or last showed: a thread opened in Mail's
  // window keeps it Mail's window.
  const modules = new Map<string, string>();
  const snapshot = createMemo(() => {
    const state = float();
    const area = desk();
    const active = activePane();
    const windows: VariantWindowInfo[] = [];
    for (const pane of props.panes().map(String)) {
      const win = state.wins[pane];
      if (!win) continue;
      const handle = manager?.getSplit(splitOf(pane as PaneId));
      const viewId = moduleOfContent(handle?.content()) ?? modules.get(pane);
      if (viewId) modules.set(pane, viewId);
      const route = router.entry(pane as PaneId)?.location.route;
      const info: VariantWindowInfo = {
        pane,
        title: handle?.displayName() ?? '',
        href: route ? formatPanePath(router.routes, route) : '',
        rect: toFraction(win.rect, area),
        state: win.state,
        snap: win.snap,
        active: pane === active,
        z: depthOf(state, pane),
      };
      if (viewId) info.viewId = viewId;
      windows.push(info);
    }
    for (const pane of modules.keys())
      if (!state.wins[pane]) modules.delete(pane);
    return { windows, overview: state.overview };
  });

  const reporter = createWindowsReporter(postToPage);
  onCleanup(reporter.stop);
  // The front window's route is the frame's location (`VARIANT_LOCATION`):
  // the page names the frame after it and restarts there.
  let location = '';
  createEffect(() => {
    if (!live()) return;
    const current = snapshot();
    reporter.report(current);
    const href = current.windows.find((win) => win.active)?.href;
    if (href && href !== location) {
      location = href;
      postToPage({ type: VARIANT_LOCATION, path: href });
    }
  });
  // A parked desk forgets what it told the page: the live one reports over
  // it, and this one reports in full once it is live again.
  createEffect(
    on(live, (isLive) => {
      if (isLive) return;
      reporter.stop();
      location = '';
    })
  );
  createEffect(() => {
    if (!live()) return;
    onCleanup(listenForWindowOps(actions));
  });

  return (
    <div ref={setRoot} class="kit-float-desk" data-kit-float-desk="">
      <For each={props.panes()}>
        {(pane, index) => {
          const id = String(pane);
          const win = () => float().wins[id];
          const hidden = () => win()?.state === 'min';
          const active = () => activePane() === id;
          const style = (): JSX.CSSProperties => {
            const current = win();
            if (!current) return { display: 'none' };
            return rectStyle(current.rect, depthOf(float(), id));
          };
          return (
            <div
              class="kit-float-window"
              style={style()}
              data-split-pane={pane}
              data-float-window=""
              data-state={win()?.state ?? 'normal'}
              data-snap={win()?.snap ?? 'none'}
              data-active={active() ? '' : undefined}
              inert={hidden()}
              aria-hidden={hidden() ? 'true' : undefined}
              ref={(element) => {
                // Capture: a view that stops the press still raises its window.
                const onPress = () => activate(id);
                element.addEventListener('pointerdown', onPress, true);
                onCleanup(() =>
                  element.removeEventListener('pointerdown', onPress, true)
                );
              }}
            >
              <FloatChrome
                title={manager?.getSplit(splitOf(pane))?.displayName() ?? ''}
                state={win()?.state ?? 'normal'}
                active={active()}
                canClose={canClose()}
                onMinimize={() => actions.minimize(id)}
                onToggleMaximize={() => {
                  update((state, area) => toggleMaximize(state, id, area));
                  activate(id);
                }}
                onClose={() => actions.close(id)}
              />
              <div class="kit-float-body">
                <PaneHiddenContext.Provider value={hidden}>
                  {props.children(pane, index)}
                </PaneHiddenContext.Provider>
              </div>
            </div>
          );
        }}
      </For>
    </div>
  );
}
