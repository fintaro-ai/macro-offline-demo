/**
 * Macro's panes as floating windows: placed at the store's boxes, raised and
 * activated by a press, minimized into an inert window, never remounted by
 * a restack, reported to the page and driven by its window ops.
 */
import type { PaneId } from '@app/lib/split-router';
import { SplitRouterProvider } from '@app/lib/split-router/solid/context';
import { SplitLayoutContext } from '@components/app/split-layout/context';
import { usePaneHidden } from '@core/context/pane-visibility';
import { cleanup, fireEvent, render } from '@solidjs/testing-library';
import { createSignal, type JSX } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  VARIANT_LOCATION,
  VARIANT_WINDOW,
  VARIANT_WINDOWS,
  type VariantWindowsMessage,
} from '../../frame-messages';
import { deskFromReport } from '../desk-layout';
import FloatingSplits from './floating-splits';
import {
  firstRect,
  maximizedRect,
  moveRect,
  snapRect,
  TITLE_HEIGHT,
} from './geometry';
import { DURATION, flyTransform, setReducedMotion } from './motion';
import { cascadeRects } from './placement';

const DESK = { width: 1600, height: 900 };

vi.mock('@solid-primitives/resize-observer', () => ({
  createElementSize: () => DESK,
}));
vi.mock('@components/app/sidebar-next/nav-items', () => ({
  SIDEBAR_NEXT_NAV_ITEMS: [{ id: 'mail' }, { id: 'tasks' }],
}));
vi.mock('@components/app/app-sidebar/sidebar', () => ({
  sidebarContent: (viewId: string) => ({ type: 'component', id: viewId }),
}));
vi.mock('@ui', () => ({
  Button: (props: JSX.ButtonHTMLAttributes<HTMLButtonElement>) => (
    <button type="button" {...props} />
  ),
}));

const spans: { name: string; attrs: Record<string, unknown> }[] = [];

vi.mock('@macro-inc/observability', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@macro-inc/observability')>()),
  Telemetry: {
    span: (name: string) => {
      const span = { name, attrs: {} as Record<string, unknown> };
      spans.push(span);
      return {
        setAttr: (key: string, value: unknown) => {
          span.attrs[key] = value;
        },
        end: () => {},
      };
    },
    error: vi.fn(),
  },
}));

type FakeAnimation = {
  keyframes: Keyframe[];
  options: KeyframeAnimationOptions;
  finish: () => void;
  cancel: () => void;
  onfinish: null | (() => void);
  oncancel: null | (() => void);
};

/** Every animation started on an element, by the element. */
const animations = new Map<Element, FakeAnimation[]>();

/** The stand-ins making a flight or a FLIP for a window, in order. */
const proxies = (root: Element) => [
  ...root.querySelectorAll<HTMLElement>('[data-kit-float-proxy]'),
];

/** Whether an animation keeps the window unseen, then fades it in. */
/** Lets `onElementConnect` callbacks of the last render run. */
const connected = () => Promise.resolve();

const revealed = (animation: FakeAnimation | undefined) =>
  animation?.keyframes[0]?.opacity === 0 &&
  animation.keyframes.every((frame) => frame.transform === undefined);

beforeEach(() => {
  setReducedMotion(false);
  spans.length = 0;
  animations.clear();
  HTMLElement.prototype.animate = function (keyframes, options) {
    const animation: FakeAnimation = {
      keyframes: keyframes as Keyframe[],
      options: options as KeyframeAnimationOptions,
      onfinish: null,
      oncancel: null,
      finish: () => animation.onfinish?.(),
      cancel: () => animation.oncancel?.(),
    };
    const list = animations.get(this) ?? [];
    list.push(animation);
    animations.set(this, list);
    return animation as unknown as Animation;
  };
  // jsdom has no ResizeObserver: `onElementConnect` hears of the
  // connection as soon as the render that attached the element is done.
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private readonly callback: () => void) {}
      observe() {
        queueMicrotask(() => this.callback());
      }
      disconnect() {}
    }
  );
  setPageWidth(1600);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  setReducedMotion(undefined);
  Reflect.deleteProperty(HTMLElement.prototype, 'animate');
});

function setPageWidth(width: number) {
  Object.defineProperty(window, 'innerWidth', {
    value: width,
    configurable: true,
  });
}

function pointer(
  type: string,
  x: number,
  y: number,
  init: MouseEventInit = {}
) {
  const event = new MouseEvent(type, {
    clientX: x,
    clientY: y,
    bubbles: true,
    button: 0,
    ...init,
  });
  Object.defineProperty(event, 'pointerId', { value: 1 });
  return event;
}

/** Drags from `from` through `to` on the title bar of `element`. */
async function drag(
  handle: Element,
  from: { x: number; y: number },
  to: { x: number; y: number },
  init: MouseEventInit = {}
) {
  handle.dispatchEvent(pointer('pointerdown', from.x, from.y, init));
  window.dispatchEvent(pointer('pointermove', to.x, to.y, init));
  await nextFrame();
}

function setup(
  initial: string[] = ['p1', 'p2', 'p3'],
  options: { live?: () => boolean; hrefs?: Record<string, string> } = {}
) {
  const [panes, setPanes] = createSignal<PaneId[]>(initial as PaneId[]);
  // Macro's last pane is the active one, as after opening it.
  const [active, setActive] = createSignal<string | undefined>(initial.at(-1));
  const closed: string[] = [];
  const views: Record<string, string> = { p1: 'mail', p2: 'tasks', p3: 'doc' };
  const manager = {
    activeSplitId: active,
    activateSplit: vi.fn((id: string) => setActive(id)),
    getSplit: (id: string) => ({
      displayName: () => `Pane ${id}`,
      content: () => ({ type: 'component', id: views[id] ?? 'doc' }),
      close: () => closed.push(id),
    }),
    getVisibleSplitCount: () => panes().length,
    openWithSplit: vi.fn(),
  };
  const router = {
    entry: (pane: string) => {
      const href = options.hrefs?.[pane];
      return href ? { location: { route: href } } : undefined;
    },
    routes: {},
    open: vi.fn(),
  };
  const onArea = vi.fn();
  const mounts: string[] = [];
  const result = render(() => (
    <SplitRouterProvider router={router as never}>
      <SplitLayoutContext.Provider value={{ manager: manager as never }}>
        <FloatingSplits
          layout={() => undefined}
          panes={panes}
          gutter={6}
          showDividers={false}
          onResize={() => {}}
          onArea={onArea}
          live={options.live}
        >
          {(pane) => {
            mounts.push(pane);
            const hidden = usePaneHidden();
            return (
              <div
                data-testid={`content-${pane}`}
                data-hidden={String(hidden())}
              >
                {pane}
              </div>
            );
          }}
        </FloatingSplits>
      </SplitLayoutContext.Provider>
    </SplitRouterProvider>
  ));
  const windowOf = (pane: string) =>
    result.container.querySelector<HTMLElement>(`[data-split-pane="${pane}"]`)!;
  return {
    result,
    windowOf,
    manager,
    router,
    setPanes,
    closed,
    mounts,
    onArea,
  };
}

const boxOf = (element: HTMLElement) => ({
  left: Number.parseFloat(element.style.left),
  top: Number.parseFloat(element.style.top),
  width: Number.parseFloat(element.style.width),
  height: Number.parseFloat(element.style.height),
});

vi.mock('@app/lib/split-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@app/lib/split-router')>()),
  formatPanePath: (_routes: unknown, route: string) => route,
}));

function fromPage(data: object) {
  window.dispatchEvent(
    new MessageEvent('message', {
      data,
      origin: location.origin,
      source: window.parent,
    })
  );
}

const nextFrame = () =>
  new Promise((resolve) => requestAnimationFrame(resolve));

/** Waits until the frame after the next one has had its turn. */
const painted = () =>
  new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));

describe('FloatingSplits', () => {
  it('places each pane as a window, cascading, and reports an unbounded area', () => {
    const { windowOf, onArea } = setup();
    expect(boxOf(windowOf('p1'))).toEqual(firstRect(DESK));
    expect(boxOf(windowOf('p2'))).toEqual(cascadeRects(2, DESK)[1]);
    expect(Number(windowOf('p3').style.zIndex)).toBeGreaterThan(
      Number(windowOf('p1').style.zIndex)
    );
    expect(onArea.mock.calls.at(-1)?.[0].width).toBeGreaterThan(100_000);
    expect(document.documentElement.hasAttribute('data-kit-float')).toBe(true);
  });

  it('raises and activates a window on a press, without remounting any pane', () => {
    const { windowOf, manager, mounts } = setup();
    const content = windowOf('p1').querySelector('[data-testid="content-p1"]');
    fireEvent.pointerDown(windowOf('p1'));
    expect(manager.activateSplit).toHaveBeenCalledWith('p1');
    expect(Number(windowOf('p1').style.zIndex)).toBeGreaterThan(
      Number(windowOf('p3').style.zIndex)
    );
    expect(windowOf('p1').hasAttribute('data-float-active')).toBe(true);
    expect(windowOf('p1').querySelector('[data-testid="content-p1"]')).toBe(
      content
    );
    expect(mounts).toEqual(['p1', 'p2', 'p3']);
  });

  it('minimizes into an inert, hidden window and activates the next one', () => {
    const { windowOf, manager } = setup();
    fireEvent.pointerDown(windowOf('p3'));
    fireEvent.click(windowOf('p3').querySelector('[aria-label="Minimize"]')!);
    const minimized = windowOf('p3');
    expect(minimized.dataset.floatState).toBe('min');
    // jsdom has no `inert` attribute reflection; the property carries it.
    expect(minimized.inert || minimized.hasAttribute('inert')).toBe(true);
    expect(
      minimized
        .querySelector('[data-testid="content-p3"]')
        ?.getAttribute('data-hidden')
    ).toBe('true');
    expect(manager.activateSplit).toHaveBeenLastCalledWith('p2');
  });

  it('maximizes on a double-click of the title bar and closes through Macro', async () => {
    const { windowOf, closed } = setup();
    fireEvent.dblClick(windowOf('p2').querySelector('[data-kit-float-title]')!);
    expect(boxOf(windowOf('p2'))).toEqual(maximizedRect(DESK));
    expect(windowOf('p2').dataset.floatState).toBe('max');
    fireEvent.click(
      windowOf('p2').querySelector('[aria-label="Close window"]')!
    );
    // The window drops away first, then Macro closes its pane.
    const out = animations.get(windowOf('p2'))?.at(-1);
    expect(out?.options.fill).toBe('forwards');
    expect(closed).toEqual([]);
    out?.finish();
    await vi.waitFor(() => expect(closed).toEqual(['p2']));
  });

  it('places a pane Macro adds in front and forgets one it closes', () => {
    const { windowOf, setPanes, result } = setup(['p1']);
    setPanes(['p1', 'p4'] as PaneId[]);
    expect(boxOf(windowOf('p4'))).toEqual(cascadeRects(2, DESK)[1]);
    setPanes(['p4'] as PaneId[]);
    expect(result.container.querySelector('[data-split-pane="p1"]')).toBeNull();
  });

  it('answers window ops and reports the windows to the page', async () => {
    const post = vi.spyOn(window.parent, 'postMessage');
    const { windowOf } = setup();
    window.dispatchEvent(
      new MessageEvent('message', {
        data: { type: VARIANT_WINDOW, op: 'snap', pane: 'p1', zone: 'left' },
        origin: location.origin,
        source: window.parent,
      })
    );
    expect(windowOf('p1').dataset.snap).toBe('left');
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const reports = post.mock.calls
      .map(([message]) => message as { type?: string; windows?: unknown[] })
      .filter((message) => message.type === VARIANT_WINDOWS);
    const last = reports.at(-1) as {
      windows: { pane: string; viewId?: string; snap: string; z: number }[];
    };
    expect(last.windows.map((win) => win.pane)).toEqual(['p1', 'p2', 'p3']);
    expect(last.windows[0]).toMatchObject({ viewId: 'mail', snap: 'left' });
    expect(last.windows[1]?.viewId).toBe('tasks');
    expect(last.windows[2]?.viewId).toBeUndefined();
  });

  it('opens a native view as a pane at its route, or shows its window', async () => {
    const post = vi.spyOn(window.parent, 'postMessage');
    const first = setup(['p1']);
    fromPage({ type: VARIANT_WINDOW, op: 'native', view: 'board' });
    await painted();
    expect(first.router.open).toHaveBeenCalledWith('/wt-native/board', {
      newPane: true,
      source: 'p1',
    });
    cleanup();
    const { windowOf, router, manager } = setup(['p1', 'p2', 'p3'], {
      hrefs: { p1: '/mail', p3: '/wt-native/board' },
    });
    fireEvent.pointerDown(windowOf('p1'));
    fromPage({ type: VARIANT_WINDOW, op: 'native', view: 'board' });
    expect(router.open).not.toHaveBeenCalled();
    expect(manager.activateSplit).toHaveBeenLastCalledWith('p3');
    await nextFrame();
    const last = post.mock.calls
      .map(([message]) => message as { type?: string; windows?: unknown[] })
      .filter((message) => message.type === VARIANT_WINDOWS)
      .at(-1) as { windows: { native?: string; viewId?: string }[] };
    expect(last.windows[2]).toMatchObject({ native: 'board' });
    expect(last.windows[2]?.viewId).toBeUndefined();
  });

  it('puts a saved arrangement back by pane order, without motion', () => {
    const { windowOf, manager } = setup(['p1', 'p2', 'p3']);
    animations.clear();
    fromPage({
      type: VARIANT_WINDOW,
      op: 'restore-layout',
      windows: [
        { href: '/mail', state: 'normal', snap: 'left' },
        {
          href: '/tasks',
          rect: { left: 0.1, top: 0.1, width: 0.4, height: 0.5 },
          state: 'normal',
          snap: 'none',
        },
        { href: '/doc', state: 'min', snap: 'none' },
      ],
      order: [2, 1, 0],
      focused: 0,
    });
    expect(boxOf(windowOf('p1'))).toEqual(snapRect('left', DESK));
    expect(boxOf(windowOf('p2'))).toEqual({
      left: 160,
      top: 90,
      width: 640,
      height: 450,
    });
    expect(windowOf('p3').dataset.floatState).toBe('min');
    expect(Number(windowOf('p1').style.zIndex)).toBeGreaterThan(
      Number(windowOf('p2').style.zIndex)
    );
    expect(manager.activateSplit).toHaveBeenLastCalledWith('p1');
    expect(animations.size).toBe(0);
  });

  it('puts a saved arrangement back without motion when its panes come later', () => {
    const { windowOf, setPanes } = setup(['p1']);
    fromPage({
      type: VARIANT_WINDOW,
      op: 'restore-layout',
      windows: [
        { href: '/mail', state: 'normal', snap: 'left' },
        { href: '/tasks', state: 'normal', snap: 'right' },
      ],
      order: [1, 0],
      focused: 0,
    });
    animations.clear();
    setPanes(['p1', 'p2'] as PaneId[]);
    expect(boxOf(windowOf('p1'))).toEqual(snapRect('left', DESK));
    expect(boxOf(windowOf('p2'))).toEqual(snapRect('right', DESK));
    expect(animations.size).toBe(0);
  });

  it('forces a waiting restore once, and drops its fallback on unmount', () => {
    vi.useFakeTimers();
    try {
      const { windowOf } = setup(['p1']);
      fromPage({
        type: VARIANT_WINDOW,
        op: 'restore-layout',
        windows: [
          { href: '/mail', state: 'normal', snap: 'left' },
          { href: '/tasks', state: 'normal', snap: 'right' },
        ],
        order: [1, 0],
        focused: 0,
      });
      expect(boxOf(windowOf('p1'))).not.toEqual(snapRect('left', DESK));
      vi.advanceTimersByTime(4000);
      expect(boxOf(windowOf('p1'))).toEqual(snapRect('left', DESK));
      cleanup();
      setup(['p1']);
      fromPage({
        type: VARIANT_WINDOW,
        op: 'restore-layout',
        windows: [
          { href: '/mail', state: 'normal', snap: 'left' },
          { href: '/tasks', state: 'normal', snap: 'right' },
        ],
        order: [1, 0],
        focused: 0,
      });
      cleanup();
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps a maximized window maximized when the page focuses or opens it', () => {
    const { windowOf } = setup();
    fromPage({ type: VARIANT_WINDOW, op: 'maximize', pane: 'p1' });
    fireEvent.pointerDown(windowOf('p3'));
    fromPage({ type: VARIANT_WINDOW, op: 'focus', pane: 'p1' });
    expect(windowOf('p1').dataset.floatState).toBe('max');
    expect(boxOf(windowOf('p1'))).toEqual(maximizedRect(DESK));
    fireEvent.pointerDown(windowOf('p3'));
    fromPage({ type: VARIANT_WINDOW, op: 'open', viewId: 'mail' });
    expect(windowOf('p1').dataset.floatState).toBe('max');
    expect(Number(windowOf('p1').style.zIndex)).toBeGreaterThan(
      Number(windowOf('p3').style.zIndex)
    );
  });

  it('keeps a snapped window in its zone when the page focuses it', () => {
    const { windowOf } = setup();
    fromPage({ type: VARIANT_WINDOW, op: 'snap', pane: 'p2', zone: 'right' });
    fireEvent.pointerDown(windowOf('p3'));
    fromPage({ type: VARIANT_WINDOW, op: 'focus', pane: 'p2' });
    expect(windowOf('p2').dataset.snap).toBe('right');
    expect(boxOf(windowOf('p2'))).toEqual(snapRect('right', DESK));
  });

  it('keeps the same content node through minimize and restore', () => {
    const { windowOf, mounts } = setup();
    const content = windowOf('p2').querySelector('[data-testid="content-p2"]');
    fromPage({ type: VARIANT_WINDOW, op: 'minimize', pane: 'p2' });
    expect(windowOf('p2').dataset.floatState).toBe('min');
    fromPage({ type: VARIANT_WINDOW, op: 'restore', pane: 'p2' });
    expect(windowOf('p2').dataset.floatState).toBe('normal');
    expect(windowOf('p2').querySelector('[data-testid="content-p2"]')).toBe(
      content
    );
    expect(mounts).toEqual(['p1', 'p2', 'p3']);
  });

  it("reports the front window's route as the frame's location", () => {
    const post = vi.spyOn(window.parent, 'postMessage');
    const { windowOf } = setup(['p1', 'p2'], {
      hrefs: { p1: '/mail', p2: '/tasks' },
    });
    const locations = () =>
      post.mock.calls
        .map(([message]) => message as { type?: string; path?: string })
        .filter((message) => message.type === VARIANT_LOCATION)
        .map((message) => message.path);
    expect(locations()).toEqual(['/tasks']);
    fireEvent.pointerDown(windowOf('p1'));
    expect(locations()).toEqual(['/tasks', '/mail']);
  });

  it('leaves the page alone while its layer is parked', async () => {
    const post = vi.spyOn(window.parent, 'postMessage');
    const [live, setLive] = createSignal(false);
    const { windowOf, mounts } = setup(['p1', 'p2'], { live });
    fromPage({ type: VARIANT_WINDOW, op: 'snap', pane: 'p1', zone: 'left' });
    expect(windowOf('p1').dataset.snap).toBe('none');
    await nextFrame();
    expect(post).not.toHaveBeenCalled();
    expect(document.documentElement.hasAttribute('data-kit-float')).toBe(false);
    setLive(true);
    fromPage({ type: VARIANT_WINDOW, op: 'snap', pane: 'p1', zone: 'left' });
    expect(windowOf('p1').dataset.snap).toBe('left');
    await nextFrame();
    expect(
      post.mock.calls.some(
        ([message]) => (message as { type?: string }).type === VARIANT_WINDOWS
      )
    ).toBe(true);
    expect(mounts).toEqual(['p1', 'p2']);
  });

  it('drags a window by its title bar and keeps it where it is dropped', async () => {
    const { windowOf, manager } = setup();
    const title = windowOf('p1').querySelector('[data-kit-float-title]')!;
    const start = boxOf(windowOf('p1'));
    const content = windowOf('p1').querySelector('[data-testid="content-p1"]');
    // Far from every line of the other windows, so no magnet pulls it.
    await drag(title, { x: 500, y: 100 }, { x: 576, y: 178 });
    expect(windowOf('p1').style.transform).toBe('translate(76px, 78px)');
    expect(
      windowOf('p1')
        .closest('[data-kit-float-desk]')
        ?.hasAttribute('data-dragging')
    ).toBe(true);
    window.dispatchEvent(pointer('pointerup', 576, 178));
    expect(windowOf('p1').style.transform).toBe('');
    expect(boxOf(windowOf('p1'))).toEqual(
      moveRect(start, { x: 76, y: 78 }, DESK)
    );
    expect(manager.activateSplit).toHaveBeenCalledWith('p1');
    expect(windowOf('p1').querySelector('[data-testid="content-p1"]')).toBe(
      content
    );
  });

  it('shows the snap zone while dragging and snaps on the drop, with undo', async () => {
    const { windowOf, result } = setup();
    const title = windowOf('p2').querySelector('[data-kit-float-title]')!;
    const start = boxOf(windowOf('p2'));
    await drag(title, { x: 500, y: 100 }, { x: 4, y: 400 });
    const ghost = result.container.querySelector<HTMLElement>(
      '[data-kit-float-ghost]'
    );
    expect(ghost && boxOf(ghost)).toEqual(snapRect('left', DESK));
    window.dispatchEvent(pointer('pointerup', 4, 400));
    expect(result.container.querySelector('[data-kit-float-ghost]')).toBeNull();
    expect(windowOf('p2').dataset.snap).toBe('left');
    expect(boxOf(windowOf('p2'))).toEqual(snapRect('left', DESK));
    // The window changed size: a stand-in reshapes, the window waits.
    expect(revealed(animations.get(windowOf('p2'))?.at(-1))).toBe(true);
    await connected();
    const [reshaping] = proxies(result.container);
    expect(animations.get(reshaping!)?.[0]?.keyframes[1]?.transform).toBe(
      'none'
    );
    expect(spans.at(-1)).toMatchObject({
      name: 'kit.window_arrange',
      attrs: { 'arrange.op': 'snap', 'window.count': 3 },
    });
    fromPage({ type: VARIANT_WINDOW, op: 'undo' });
    expect(windowOf('p2').dataset.snap).toBe('none');
    expect(boxOf(windowOf('p2'))).toEqual(start);
    fromPage({ type: VARIANT_WINDOW, op: 'redo' });
    expect(windowOf('p2').dataset.snap).toBe('left');
  });

  it('puts a dragged window back on Escape', async () => {
    const { windowOf } = setup();
    const title = windowOf('p1').querySelector('[data-kit-float-title]')!;
    const start = boxOf(windowOf('p1'));
    await drag(title, { x: 500, y: 100 }, { x: 700, y: 300 });
    window.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })
    );
    expect(windowOf('p1').style.transform).toBe('');
    expect(boxOf(windowOf('p1'))).toEqual(start);
    window.dispatchEvent(pointer('pointerup', 700, 300));
    expect(boxOf(windowOf('p1'))).toEqual(start);
  });

  it('pulls a maximized window out at its free size', async () => {
    const { windowOf } = setup();
    const free = boxOf(windowOf('p1'));
    fromPage({ type: VARIANT_WINDOW, op: 'maximize', pane: 'p1' });
    const title = windowOf('p1').querySelector('[data-kit-float-title]')!;
    await drag(title, { x: 800, y: 20 }, { x: 820, y: 200 }, { ctrlKey: true });
    expect(windowOf('p1').dataset.floatState).toBe('normal');
    const box = boxOf(windowOf('p1'));
    expect(box.width).toBe(free.width);
    // The grabbed point of the title stays under the pointer.
    const [dx = 0, dy = 0] = (
      windowOf('p1').style.transform.match(/-?[\d.]+/g) ?? []
    ).map(Number);
    const share = (800 - maximizedRect(DESK).left) / maximizedRect(DESK).width;
    expect(box.top + dy).toBeLessThanOrEqual(200);
    expect(box.top + dy + TITLE_HEIGHT).toBeGreaterThanOrEqual(200);
    expect(box.left + dx + share * box.width).toBeCloseTo(820, 0);
    window.dispatchEvent(pointer('pointerup', 820, 200));
    expect(windowOf('p1').dataset.floatState).toBe('normal');
    expect(boxOf(windowOf('p1')).top).toBe(box.top + dy);
  });

  it('keeps a window opened during a drag when the drag is cancelled', async () => {
    const { windowOf, setPanes } = setup(['p1', 'p2']);
    const title = windowOf('p1').querySelector('[data-kit-float-title]')!;
    const start = boxOf(windowOf('p1'));
    await drag(title, { x: 500, y: 100 }, { x: 700, y: 300 });
    setPanes(['p1', 'p2', 'p4'] as PaneId[]);
    window.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })
    );
    expect(boxOf(windowOf('p1'))).toEqual(start);
    expect(windowOf('p4').style.display).not.toBe('none');
    expect(boxOf(windowOf('p4')).width).toBeGreaterThan(0);
  });

  it('ends a drag when its window closes', async () => {
    const { windowOf, setPanes, result } = setup(['p1', 'p2']);
    const title = windowOf('p2').querySelector('[data-kit-float-title]')!;
    await drag(title, { x: 500, y: 100 }, { x: 700, y: 300 });
    const desk = result.container.querySelector('[data-kit-float-desk]')!;
    expect(desk.hasAttribute('data-dragging')).toBe(true);
    setPanes(['p1'] as PaneId[]);
    expect(desk.hasAttribute('data-dragging')).toBe(false);
    window.dispatchEvent(pointer('pointermove', 900, 500));
    await nextFrame();
    expect(windowOf('p1').style.transform).toBe('');
  });

  it('only snaps on a wide tablet and does not move on a narrow one', async () => {
    setPageWidth(1100);
    const { windowOf } = setup();
    const title = windowOf('p1').querySelector('[data-kit-float-title]')!;
    const start = boxOf(windowOf('p1'));
    await drag(title, { x: 500, y: 100 }, { x: 700, y: 300 });
    window.dispatchEvent(pointer('pointerup', 700, 300));
    expect(boxOf(windowOf('p1'))).toEqual(start);
    await drag(title, { x: 500, y: 100 }, { x: 1598, y: 2 });
    window.dispatchEvent(pointer('pointerup', 1598, 2));
    expect(windowOf('p1').dataset.snap).toBe('right');
    setPageWidth(900);
    const other = windowOf('p2').querySelector('[data-kit-float-title]')!;
    const before = boxOf(windowOf('p2'));
    await drag(other, { x: 500, y: 100 }, { x: 4, y: 400 });
    window.dispatchEvent(pointer('pointerup', 4, 400));
    expect(boxOf(windowOf('p2'))).toEqual(before);
    expect(windowOf('p2').style.transform).toBe('');
  });

  it('fills the desk with every window on a tablet, and gives the free boxes back on a desktop', () => {
    setPageWidth(900);
    const { windowOf } = setup();
    for (const pane of ['p1', 'p2', 'p3'])
      expect(windowOf(pane).dataset.floatState).toBe('max');
    const desk = document.querySelector('[data-kit-float-desk]') as HTMLElement;
    expect(desk.dataset.policy).toBe('none');
    // The windows fill the desk anyway: no Maximize or Restore by hand.
    expect(windowOf('p1').querySelector('[aria-label="Restore"]')).toBeNull();
    setPageWidth(1600);
    window.dispatchEvent(new Event('resize'));
    expect(desk.dataset.policy).toBe('free');
    expect(windowOf('p1').dataset.floatState).toBe('normal');
    expect(boxOf(windowOf('p1'))).toEqual(firstRect(DESK));
    expect(
      windowOf('p1').querySelector('[aria-label="Maximize"]')
    ).not.toBeNull();
  });

  it('reports a fitted window as it was before the fit, so a tablet saves the desktop arrangement', async () => {
    const post = vi.spyOn(window.parent, 'postMessage');
    const { windowOf } = setup();
    fromPage({ type: VARIANT_WINDOW, op: 'snap', pane: 'p2', zone: 'br' });
    setPageWidth(1100);
    window.dispatchEvent(new Event('resize'));
    expect(windowOf('p1').dataset.floatState).toBe('max');
    expect(windowOf('p2').dataset.snap).toBe('right');
    await nextFrame();
    const last = post.mock.calls
      .map(([message]) => message as VariantWindowsMessage)
      .filter((message) => message.type === VARIANT_WINDOWS)
      .at(-1);
    const [p1, p2] = last?.windows ?? [];
    expect(p1).toMatchObject({ state: 'max' });
    expect(p1?.unfit).toMatchObject({ state: 'normal', snap: 'none' });
    expect(p2).toMatchObject({ snap: 'right' });
    expect(p2?.unfit).toMatchObject({ state: 'normal', snap: 'br' });
    const saved = deskFromReport(last?.windows ?? []);
    expect(saved.windows[0]).toMatchObject({ state: 'normal', snap: 'none' });
    expect(saved.windows[1]).toMatchObject({ state: 'normal', snap: 'br' });
  });

  it('has no resize zones where a pointer cannot resize', () => {
    setPageWidth(1100);
    const { windowOf } = setup();
    expect(windowOf('p1').querySelector('[data-kit-float-resize]')).toBeNull();
    setPageWidth(1600);
    window.dispatchEvent(new Event('resize'));
    expect(
      windowOf('p1').querySelector('[data-kit-float-resize]')
    ).not.toBeNull();
  });

  it('resizes from an edge, and a maximized window has no resize zones', async () => {
    const { windowOf } = setup();
    const start = boxOf(windowOf('p1'));
    const corner = windowOf('p1').querySelector(
      '[data-kit-float-resize="se"]'
    )!;
    corner.dispatchEvent(pointer('pointerdown', 900, 800));
    window.dispatchEvent(pointer('pointermove', 860, 780));
    await nextFrame();
    expect(Number.parseFloat(windowOf('p1').style.width)).toBe(
      start.width - 40
    );
    window.dispatchEvent(pointer('pointerup', 860, 780));
    expect(boxOf(windowOf('p1'))).toEqual({
      ...start,
      width: start.width - 40,
      height: start.height - 20,
    });
    fromPage({ type: VARIANT_WINDOW, op: 'maximize', pane: 'p1' });
    expect(windowOf('p1').querySelector('[data-kit-float-resize]')).toBeNull();
  });

  it('pulls a dragged window onto the lines of the others, and draws the line', async () => {
    const { windowOf, result } = setup();
    const title = windowOf('p3').querySelector('[data-kit-float-title]')!;
    const guideOf = (axis: string) =>
      result.container.querySelector<HTMLElement>(
        `[data-kit-float-guide="${axis}"]`
      );
    // p3 starts at 280, 128 and p2's left edge is at 252: 4 px away.
    await drag(title, { x: 500, y: 100 }, { x: 476, y: 140 });
    expect(windowOf('p3').style.transform).toBe('translate(-28px, 40px)');
    expect(guideOf('x')?.style.left).toBe('252px');
    expect(guideOf('y')).toBeNull();
    window.dispatchEvent(pointer('pointerup', 476, 140));
    expect(guideOf('x')).toBeNull();
    expect(boxOf(windowOf('p3'))).toMatchObject({ left: 252, top: 168 });
  });

  it('moves freely while Ctrl or Cmd is held', async () => {
    const { windowOf, result } = setup();
    const title = windowOf('p3').querySelector('[data-kit-float-title]')!;
    await drag(
      title,
      { x: 500, y: 100 },
      { x: 476, y: 140 },
      { ctrlKey: true }
    );
    expect(windowOf('p3').style.transform).toBe('translate(-24px, 40px)');
    expect(result.container.querySelector('[data-kit-float-guide]')).toBeNull();
    window.dispatchEvent(pointer('pointerup', 476, 140, { ctrlKey: true }));
    expect(boxOf(windowOf('p3'))).toMatchObject({ left: 256, top: 168 });
  });

  it('takes the free half beside a snapped window from a little way off its edge', async () => {
    const { windowOf, result } = setup();
    fromPage({ type: VARIANT_WINDOW, op: 'snap', pane: 'p1', zone: 'left' });
    const title = windowOf('p3').querySelector('[data-kit-float-title]')!;
    const edge = snapRect('left', DESK);
    // 40 px past the snapped window's edge: nowhere near the desk's own.
    const at = { x: edge.left + edge.width + 40, y: 400 };
    await drag(title, { x: 500, y: 100 }, at);
    const ghost = result.container.querySelector<HTMLElement>(
      '[data-kit-float-ghost]'
    );
    expect(ghost && boxOf(ghost)).toEqual(snapRect('right', DESK));
    window.dispatchEvent(pointer('pointerup', at.x, at.y));
    expect(windowOf('p3').dataset.snap).toBe('right');
    expect(boxOf(windowOf('p3'))).toEqual(snapRect('right', DESK));
  });

  it('does not snap beside a snapped window while Ctrl or Cmd is held', async () => {
    const { windowOf, result } = setup();
    fromPage({ type: VARIANT_WINDOW, op: 'snap', pane: 'p1', zone: 'left' });
    const title = windowOf('p3').querySelector('[data-kit-float-title]')!;
    const edge = snapRect('left', DESK);
    const at = { x: edge.left + edge.width + 40, y: 400 };
    await drag(title, { x: 500, y: 100 }, at, { metaKey: true });
    expect(result.container.querySelector('[data-kit-float-ghost]')).toBeNull();
    window.dispatchEvent(pointer('pointerup', at.x, at.y, { metaKey: true }));
    expect(windowOf('p3').dataset.snap).toBe('none');
  });

  it('pulls a resized edge onto the line of another window', async () => {
    const { windowOf, result } = setup();
    const start = boxOf(windowOf('p1'));
    const corner = windowOf('p1').querySelector(
      '[data-kit-float-resize="se"]'
    )!;
    // p2 ends at 1404; the pointer alone would end at 1401.
    corner.dispatchEvent(pointer('pointerdown', 900, 800));
    window.dispatchEvent(pointer('pointermove', 925, 800));
    await nextFrame();
    expect(Number.parseFloat(windowOf('p1').style.width)).toBe(
      1404 - start.left
    );
    expect(
      result.container.querySelector<HTMLElement>('[data-kit-float-guide="x"]')
        ?.style.left
    ).toBe('1404px');
    window.dispatchEvent(pointer('pointerup', 925, 800));
    expect(result.container.querySelector('[data-kit-float-guide]')).toBeNull();
    expect(boxOf(windowOf('p1')).width).toBe(1404 - start.left);
  });

  it('opens a new window into the free half beside a snapped one', () => {
    const { windowOf, setPanes } = setup(['p1']);
    fromPage({ type: VARIANT_WINDOW, op: 'snap', pane: 'p1', zone: 'left' });
    setPanes(['p1', 'p4'] as PaneId[]);
    expect(windowOf('p4').dataset.snap).toBe('right');
    expect(boxOf(windowOf('p4'))).toEqual(snapRect('right', DESK));
    expect(boxOf(windowOf('p1'))).toEqual(snapRect('left', DESK));
  });

  it('flies a new window out of the launcher entry the page sent', async () => {
    const { windowOf, setPanes, manager, result } = setup(['p1']);
    const from = { left: 10, top: 300, width: 40, height: 40 };
    fromPage({ type: VARIANT_WINDOW, op: 'open', viewId: 'tasks', from });
    await painted();
    expect(manager.openWithSplit).toHaveBeenCalled();
    setPanes(['p1', 'p4'] as PaneId[]);
    // The stand-in flies; the window waits unseen in its box and shows as
    // the stand-in lands.
    await connected();
    const standIn = result.container.querySelector('[data-kit-float-opening]');
    expect(animations.get(standIn!)?.[0]?.keyframes[0]?.transform).toBe(
      flyTransform(from, boxOf(windowOf('p4')))
    );
    expect(revealed(animations.get(windowOf('p4'))?.[0])).toBe(true);
  });

  it('never scales a window while its view lays out', () => {
    const { windowOf, setPanes, result } = setup(['p1']);
    const from = { left: 10, top: 300, width: 40, height: 40 };
    fromPage({ type: VARIANT_WINDOW, op: 'open', viewId: 'tasks', from });
    setPanes(['p1', 'p4'] as PaneId[]);
    fromPage({ type: VARIANT_WINDOW, op: 'maximize', pane: 'p1' });
    fromPage({ type: VARIANT_WINDOW, op: 'minimize', pane: 'p4', from });
    fromPage({ type: VARIANT_WINDOW, op: 'restore', pane: 'p4' });
    // A view measures itself as it mounts or resizes; a scale would make it
    // read the drawn box and keep a narrow layout after the motion.
    const opened = animations.get(windowOf('p4')) ?? [];
    const entering = [
      ...(animations.get(windowOf('p1')) ?? []),
      opened[0],
      opened.at(-1),
    ].flatMap((motion) => motion ?? []);
    expect(entering).toHaveLength(3);
    for (const motion of entering)
      expect(revealed(motion), JSON.stringify(motion.keyframes)).toBe(true);
    // Stand-ins make the maximize and the restore.
    expect(proxies(result.container)).toHaveLength(2);
  });

  it('opens a window by an append at the end of the desk, behind no window', () => {
    const { setPanes, result } = setup(['p1']);
    const desk = result.container.querySelector('[data-kit-float-desk]');
    const children = () =>
      [...(desk?.children ?? [])].map(
        (child) =>
          child.getAttribute('data-split-pane') ??
          (child.hasAttribute('data-kit-float-layer') ? 'layer' : 'tail')
      );
    expect(children()).toEqual(['layer', 'p1', 'tail']);

    // The stand-in and the overview stay in the layer; a new window and
    // its tail come last.
    fromPage({
      type: VARIANT_WINDOW,
      op: 'open',
      viewId: 'tasks',
      from: { left: 10, top: 300, width: 40, height: 40 },
    });
    expect(children()).toEqual(['layer', 'p1', 'tail']);
    setPanes(['p1', 'p4'] as PaneId[]);
    expect(children()).toEqual(['layer', 'p1', 'tail', 'p4', 'tail']);
    fromPage({ type: VARIANT_WINDOW, op: 'overview', on: true });
    expect(children()).toEqual(['layer', 'p1', 'tail', 'p4', 'tail']);
  });

  it('draws the new window at once, and the pane takes over from it', async () => {
    const { windowOf, setPanes, result, manager } = setup(['p1']);
    const from = { left: 10, top: 300, width: 40, height: 40 };
    fromPage({ type: VARIANT_WINDOW, op: 'open', viewId: 'tasks', from });
    // Macro makes the pane in one long task: it starts once the stand-in
    // has been painted, so the press answers first.
    expect(manager.openWithSplit).not.toHaveBeenCalled();
    await painted();
    expect(manager.openWithSplit).toHaveBeenCalledTimes(1);
    // Before Macro has made the pane, a stand-in flies out of the launcher
    // to where the window lands.
    const standIn = result.container.querySelector<HTMLElement>(
      '[data-kit-float-opening]'
    );
    expect(standIn).not.toBeNull();
    if (!standIn) return;
    expect(standIn.hasAttribute('data-split-pane')).toBe(false);
    await connected();
    const landing = boxOf(standIn);
    expect(animations.get(standIn)?.[0]?.keyframes[0]?.transform).toBe(
      flyTransform(from, landing)
    );
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    setPanes(['p1', 'p4'] as PaneId[]);

    expect(boxOf(windowOf('p4'))).toEqual(landing);
    // The stand-in finishes its flight; the window shows as it lands.
    const take = animations.get(windowOf('p4'));
    expect(take).toHaveLength(1);
    expect(revealed(take?.[0])).toBe(true);
    expect(take?.[0]?.options.duration).toBeLessThanOrEqual(
      DURATION.open + DURATION.fadeIn
    );
    // Once landed, the stand-in fades out and goes.
    vi.advanceTimersByTime(DURATION.open);
    const out = animations.get(standIn)?.at(-1);
    expect(out?.keyframes.at(-1)?.opacity).toBe(0);
    out?.finish();
    await vi.runAllTimersAsync();
    expect(
      result.container.querySelector('[data-kit-float-opening]')
    ).toBeNull();
  });

  it('takes the stand-in down when the open shows a window Macro had', () => {
    const { result, manager } = setup(['p1', 'p2']);
    fromPage({
      type: VARIANT_WINDOW,
      op: 'open',
      viewId: 'tasks',
      newWindow: true,
    });
    expect(
      result.container.querySelector('[data-kit-float-opening]')
    ).not.toBeNull();
    manager.activateSplit('p1');
    // It fades out, then goes.
    const standIn = result.container.querySelector<HTMLElement>(
      '[data-kit-float-opening]'
    );
    expect(
      standIn && animations.get(standIn)?.at(-1)?.keyframes.at(-1)?.opacity
    ).toBe(0);
  });

  it('keeps a minimized window drawn while it flies into the launcher', async () => {
    const { windowOf } = setup();
    const from = { left: 10, top: 300, width: 40, height: 40 };
    fromPage({ type: VARIANT_WINDOW, op: 'minimize', pane: 'p2', from });
    const element = windowOf('p2');
    expect(element.hasAttribute('data-parked')).toBe(true);
    expect(element.hasAttribute('data-leaving')).toBe(true);
    const fly = animations.get(element)?.at(-1);
    expect(fly?.options.fill).toBe('forwards');
    expect(fly?.keyframes.at(-1)?.transform).toBe(
      flyTransform(from, boxOf(element))
    );
    fromPage({ type: VARIANT_WINDOW, op: 'restore', pane: 'p2' });
    expect(element.hasAttribute('data-leaving')).toBe(false);
    expect(element.hasAttribute('data-parked')).toBe(false);
    // Restoring flies a stand-in back out of the same entry; the window
    // shows as it lands.
    expect(revealed(animations.get(element)?.at(-1))).toBe(true);
    await connected();
    const [back] = proxies(document.body);
    expect(animations.get(back!)?.[0]?.keyframes[0]?.transform).toBe(
      flyTransform(from, boxOf(element))
    );
  });

  it('scales every window into the overview and picks one', () => {
    const { windowOf, result, manager } = setup();
    fromPage({ type: VARIANT_WINDOW, op: 'minimize', pane: 'p1' });
    fromPage({ type: VARIANT_WINDOW, op: 'overview', on: true });
    const picks = result.container.querySelectorAll('[data-kit-float-pick]');
    expect(picks).toHaveLength(3);
    expect(windowOf('p1').hasAttribute('data-parked')).toBe(false);
    for (const pane of ['p1', 'p2', 'p3']) {
      expect(windowOf(pane).style.transform).toMatch(/scale/);
      expect(windowOf(pane).inert || windowOf(pane).hasAttribute('inert')).toBe(
        true
      );
    }
    expect(spans.at(-1)?.attrs['arrange.op']).toBe('overview');
    fireEvent.click(
      result.container.querySelector('[data-kit-float-pick="p1"]')!
    );
    expect(result.container.querySelector('[data-kit-float-pick]')).toBeNull();
    expect(windowOf('p1').dataset.floatState).toBe('normal');
    expect(windowOf('p1').style.transform).toBe('');
    expect(manager.activateSplit).toHaveBeenLastCalledWith('p1');
  });

  it('moves windows between grid boxes for an op while the overview is on', () => {
    const { windowOf } = setup();
    fromPage({ type: VARIANT_WINDOW, op: 'overview', on: true });
    animations.clear();
    fromPage({ type: VARIANT_WINDOW, op: 'maximize', pane: 'p1' });
    const element = windowOf('p1');
    expect(element.style.transform).toMatch(/scale/);
    const motion = animations.get(element)?.at(-1);
    expect(motion?.keyframes.at(-1)?.transform).toBe(element.style.transform);
    expect(motion?.keyframes[0]?.transform).toMatch(/scale/);
  });

  it('closes open menus before the overview scales the windows', () => {
    setup();
    const menu = document.createElement('div');
    menu.setAttribute('role', 'menu');
    const keys: string[] = [];
    menu.addEventListener('keydown', (event) => keys.push(event.key));
    document.body.append(menu);
    fromPage({ type: VARIANT_WINDOW, op: 'overview', on: true });
    expect(keys).toEqual(['Escape']);
    menu.remove();
  });

  it('moves focus on when an undo puts the active window away', () => {
    const { windowOf, manager } = setup();
    fromPage({ type: VARIANT_WINDOW, op: 'minimize', pane: 'p3' });
    fromPage({ type: VARIANT_WINDOW, op: 'restore', pane: 'p3' });
    expect(manager.activateSplit).toHaveBeenLastCalledWith('p3');
    fromPage({ type: VARIANT_WINDOW, op: 'undo' });
    expect(windowOf('p3').dataset.floatState).toBe('min');
    expect(manager.activateSplit).toHaveBeenLastCalledWith('p2');
    expect(windowOf('p2').hasAttribute('data-float-active')).toBe(true);
  });

  it('leaves the overview on Escape', () => {
    const { result } = setup();
    fromPage({ type: VARIANT_WINDOW, op: 'overview', on: true });
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(result.container.querySelector('[data-kit-float-pick]')).toBeNull();
  });

  it('puts every window away for "show desktop" and brings them back', async () => {
    const post = vi.spyOn(window.parent, 'postMessage');
    const { windowOf } = setup();
    fromPage({ type: VARIANT_WINDOW, op: 'desktop', on: true });
    for (const pane of ['p1', 'p2', 'p3']) {
      expect(windowOf(pane).hasAttribute('data-parked')).toBe(true);
      expect(
        windowOf(pane)
          .querySelector(`[data-testid="content-${pane}"]`)
          ?.getAttribute('data-hidden')
      ).toBe('true');
    }
    await nextFrame();
    const report = post.mock.calls
      .map(([message]) => message as { type?: string; desktop?: boolean })
      .filter((message) => message.type === VARIANT_WINDOWS)
      .at(-1);
    expect(report?.desktop).toBe(true);
    fromPage({ type: VARIANT_WINDOW, op: 'desktop', on: false });
    expect(windowOf('p2').hasAttribute('data-parked')).toBe(false);
  });

  it('arranges the windows, and undo puts them back', () => {
    const { windowOf } = setup();
    const before = boxOf(windowOf('p1'));
    fromPage({ type: VARIANT_WINDOW, op: 'arrange', mode: 'tile' });
    expect(boxOf(windowOf('p1'))).not.toEqual(before);
    expect(spans.at(-1)?.attrs['arrange.op']).toBe('arrange.tile');
    fromPage({ type: VARIANT_WINDOW, op: 'undo' });
    expect(boxOf(windowOf('p1'))).toEqual(before);
  });
});
