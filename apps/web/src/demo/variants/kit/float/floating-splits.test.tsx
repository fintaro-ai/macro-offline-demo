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
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  VARIANT_LOCATION,
  VARIANT_WINDOW,
  VARIANT_WINDOWS,
} from '../../frame-messages';
import FloatingSplits from './floating-splits';
import { cascade, firstRect, maximizedRect, snapRect } from './geometry';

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

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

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
  return { result, windowOf, manager, setPanes, closed, mounts, onArea };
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

describe('FloatingSplits', () => {
  it('places each pane as a window, cascading, and reports an unbounded area', () => {
    const { windowOf, onArea } = setup();
    expect(boxOf(windowOf('p1'))).toEqual(firstRect(DESK));
    expect(boxOf(windowOf('p2'))).toEqual(cascade(firstRect(DESK), DESK));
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
    expect(windowOf('p1').hasAttribute('data-active')).toBe(true);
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
    expect(minimized.dataset.state).toBe('min');
    // jsdom has no `inert` attribute reflection; the property carries it.
    expect(minimized.inert || minimized.hasAttribute('inert')).toBe(true);
    expect(
      minimized
        .querySelector('[data-testid="content-p3"]')
        ?.getAttribute('data-hidden')
    ).toBe('true');
    expect(manager.activateSplit).toHaveBeenLastCalledWith('p2');
  });

  it('maximizes on a double-click of the title bar and closes through Macro', () => {
    const { windowOf, closed } = setup();
    fireEvent.dblClick(windowOf('p2').querySelector('[data-kit-float-title]')!);
    expect(boxOf(windowOf('p2'))).toEqual(maximizedRect(DESK));
    expect(windowOf('p2').dataset.state).toBe('max');
    fireEvent.click(
      windowOf('p2').querySelector('[aria-label="Close window"]')!
    );
    expect(closed).toEqual(['p2']);
  });

  it('places a pane Macro adds in front and forgets one it closes', () => {
    const { windowOf, setPanes, result } = setup(['p1']);
    setPanes(['p1', 'p4'] as PaneId[]);
    expect(boxOf(windowOf('p4'))).toEqual(cascade(firstRect(DESK), DESK));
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

  it('keeps a maximized window maximized when the page focuses or opens it', () => {
    const { windowOf } = setup();
    fromPage({ type: VARIANT_WINDOW, op: 'maximize', pane: 'p1' });
    fireEvent.pointerDown(windowOf('p3'));
    fromPage({ type: VARIANT_WINDOW, op: 'focus', pane: 'p1' });
    expect(windowOf('p1').dataset.state).toBe('max');
    expect(boxOf(windowOf('p1'))).toEqual(maximizedRect(DESK));
    fireEvent.pointerDown(windowOf('p3'));
    fromPage({ type: VARIANT_WINDOW, op: 'open', viewId: 'mail' });
    expect(windowOf('p1').dataset.state).toBe('max');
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
    expect(windowOf('p2').dataset.state).toBe('min');
    fromPage({ type: VARIANT_WINDOW, op: 'restore', pane: 'p2' });
    expect(windowOf('p2').dataset.state).toBe('normal');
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
});
