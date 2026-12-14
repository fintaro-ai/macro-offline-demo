/**
 * The live edit's page layer: the chips and the bar in a dock that keeps
 * clear of the Demo button, the agent's call window and the phone's dock, and
 * the agents' cursors over the editor. It renders itself into a div of its
 * own, on the first run, and goes with the run's controls, so no shell file
 * knows about it.
 */

import { isTouchDevice } from '@core/mobile/isTouchDevice';
import { getSafeAreaInset } from '@core/mobile/safeAreaInsets';
import { fireAndForget } from '@core/util/fireAndForget';
import { createSignal, onCleanup, onMount } from 'solid-js';
import { render } from 'solid-js/web';
import type { Box } from '../agent/fx/geometry';
import { HOT_CORNER_SIZE } from '../ui/hot-corner';
import {
  liveEditOverlay,
  liveEditSession,
  liveEditState,
  setLiveSpeed,
} from './live';
import type { PlacedAnchor } from './overlay';
import { AgentCursors, LiveDockContent } from './presence';
import { type DockAnchor, hotCornerBox, placeDock } from './presence-model';
import { isActiveStatus } from './session';
import { LIVE_EDIT_UI_ATTRIBUTE } from './user-input';

/** The layer's host element. */
export const LAYER_ATTRIBUTE = 'data-demo-live-edit-layer';

/** What the dock keeps clear of, by the attribute each carries. */
const OBSTACLE_SELECTOR = [
  '[data-demo-shell-trigger]',
  '[data-demo-agent-window]',
  '[data-demo-fx-card]',
  '[data-mobile-dock-island]',
  '[data-float-region]',
  // The canvas's drawing tools (centered at the bottom of a desktop canvas).
  '[role="toolbar"][aria-label="Drawing tools"]',
].join(',');

/** How often the dock and the cursors look at the page again. */
const FRAME_MS = 120;

/** The gap the dock keeps from a caret, so it does not hide the place being written. */
const CARET_ROOM = 8;

function boxOf(rect: DOMRect): Box | undefined {
  if (rect.width <= 0 || rect.height <= 0) return undefined;
  return {
    left: rect.left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
  };
}

/** The boxes the dock must not cover now. */
function obstaclesNow(
  viewport: { width: number; height: number },
  touch: boolean,
  placed: readonly PlacedAnchor[]
): Box[] {
  const boxes: Box[] = [];
  for (const element of document.querySelectorAll(OBSTACLE_SELECTOR)) {
    if (element.closest(`[${LIVE_EDIT_UI_ATTRIBUTE}]`)) continue;
    const box = boxOf(element.getBoundingClientRect());
    if (box) boxes.push(box);
  }
  if (!touch) boxes.push(hotCornerBox(viewport, HOT_CORNER_SIZE));
  for (const each of placed) {
    for (const rect of each.anchor.rects()) {
      boxes.push({
        left: rect.left - CARET_ROOM,
        top: rect.top - CARET_ROOM,
        width: rect.width + CARET_ROOM * 2,
        height: rect.height + CARET_ROOM * 2,
      });
    }
  }
  return boxes;
}

/** How far the phone's own bottom chrome reaches up from the window's bottom edge. */
function bottomChromeNow(viewportHeight: number): number {
  let reach = 0;
  for (const element of document.querySelectorAll(
    '[data-mobile-dock-island],[data-float-region]'
  )) {
    const box = boxOf(element.getBoundingClientRect());
    if (box) reach = Math.max(reach, viewportHeight - box.top);
  }
  return reach;
}

function LiveEditLayer() {
  const overlay = liveEditOverlay();
  const [placed, setPlaced] = createSignal<readonly PlacedAnchor[]>(
    overlay.list()
  );
  const [tick, setTick] = createSignal(0);
  const [position, setPosition] = createSignal<{
    anchor: DockAnchor;
    left: number;
    top: number;
  }>();
  let dock: HTMLDivElement | undefined;

  const arrange = () => {
    setTick((value) => value + 1);
    if (!dock) return;
    const viewport = { width: window.innerWidth, height: window.innerHeight };
    const box = dock.getBoundingClientRect();
    if (box.width === 0) return;
    const touch = isTouchDevice();
    const next = placeDock({
      viewport,
      size: { width: box.width, height: box.height },
      obstacles: obstaclesNow(viewport, touch, overlay.list()),
      touch,
      bottomChrome: touch ? bottomChromeNow(viewport.height) : 0,
      topInset: touch ? getSafeAreaInset('top') : 0,
      // Once the run is over nothing is being written, so the dock goes back to
      // its first free place instead of staying where a cursor once pushed it.
      current: isActiveStatus(liveEditState().status)
        ? position()?.anchor
        : undefined,
    });
    const current = position();
    if (
      current &&
      current.anchor === next.anchor &&
      current.left === next.box.left &&
      current.top === next.box.top
    ) {
      return;
    }
    setPosition({
      anchor: next.anchor,
      left: next.box.left,
      top: next.box.top,
    });
  };

  onMount(() => {
    const stop = overlay.subscribe(() => setPlaced(overlay.list()));
    const timer = window.setInterval(arrange, FRAME_MS);
    window.addEventListener('resize', arrange);
    window.addEventListener('scroll', arrange, true);
    arrange();
    onCleanup(() => {
      stop();
      window.clearInterval(timer);
      window.removeEventListener('resize', arrange);
      window.removeEventListener('scroll', arrange, true);
    });
  });

  const session = () => liveEditSession();

  return (
    <>
      <AgentCursors
        placed={placed()}
        agents={liveEditState().agents}
        tick={tick()}
      />
      <div
        ref={dock}
        {...{ [LIVE_EDIT_UI_ATTRIBUTE]: '' }}
        data-demo-live-dock
        data-status={liveEditState().status}
        data-anchor={position()?.anchor ?? 'pending'}
        class="menu-surface fixed z-float flex max-w-[calc(100vw-24px)] flex-col rounded-2xl px-3 py-2"
        style={{
          left: `${position()?.left ?? 12}px`,
          top: `${position()?.top ?? 12}px`,
          // Measured before it is placed: keep it out of sight until then.
          visibility: position() ? 'visible' : 'hidden',
        }}
      >
        <LiveDockContent
          state={liveEditState()}
          onPause={() => session().pause()}
          onResume={() => session().resume()}
          onStop={() => session().stop()}
          onRestart={() =>
            fireAndForget(session().restart(), 'demo.live_edit.restart')
          }
          onSpeed={setLiveSpeed}
          onClose={() => session().dismiss()}
        />
      </div>
    </>
  );
}

/**
 * Puts the layer on the page and returns what takes it off again. A second
 * call before that is not needed: `live.ts` keeps the one it made.
 */
export function mountLiveEditLayer(): () => void {
  const host = document.createElement('div');
  host.setAttribute(LAYER_ATTRIBUTE, '');
  document.body.append(host);
  const dispose = render(() => <LiveEditLayer />, host);
  return () => {
    dispose();
    host.remove();
  };
}
