/**
 * The dock, driven as a person would: click, Shift-click, middle click, rest
 * the pointer, the window marks, the put-away tiles, the stack and the phone
 * bar.
 */
import { cleanup, fireEvent, render } from '@solidjs/testing-library';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { VariantNavMessage, VariantWindowInfo } from '../frame-messages';
import { VARIANT_NAV } from '../frame-messages';
import { PRELOAD_REST_MS } from './entry';
import { Launcher, type LauncherProps } from './launcher';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const NAV: VariantNavMessage = {
  type: VARIANT_NAV,
  items: [],
  active: 'mail',
  unread: { mail: { has: true, count: 4 } },
};

const AWAY: VariantWindowInfo = {
  pane: 'p9',
  viewId: 'calendar',
  title: 'Calendar',
  href: '/calendar',
  rect: { left: 0, top: 0, width: 0.5, height: 0.5 },
  state: 'min',
  snap: 'none',
  active: false,
  z: 0,
};

function renderDock(patch: Partial<LauncherProps> = {}) {
  const handlers = {
    onPopup: vi.fn(),
    onOpen: vi.fn(),
    onPreload: vi.fn(),
    onRestore: vi.fn(),
    onOverview: vi.fn(),
    onSearch: vi.fn(),
    onCreate: vi.fn(),
    onExit: vi.fn(),
  };
  const view = render(() => (
    <Launcher
      groups={[
        { id: 'start', ids: ['home', 'mail'] },
        { id: 'work', ids: ['tasks'] },
      ]}
      active="mail"
      nav={NAV}
      marks={{ tasks: { state: 'front', count: 1, panes: ['p1'] } }}
      phone={false}
      width={1440}
      away={[]}
      windowCount={0}
      overview={false}
      popup={undefined}
      {...handlers}
      {...patch}
    />
  ));
  const entry = (id: string) =>
    view.container.querySelector<HTMLElement>(`[data-kit-launch="${id}"]`);
  return { ...handlers, entry, container: view.container };
}

describe('Werkbank dock', () => {
  it('lists the modules, marks the one in front and shows the unread count', () => {
    const { entry } = renderDock();
    expect(entry('mail')?.getAttribute('aria-current')).toBe('page');
    expect(entry('mail')?.getAttribute('data-kind')).toBe('macro');
    expect(entry('mail')?.textContent).toContain('4');
    expect(entry('home')?.getAttribute('aria-keyshortcuts')).toBe('Alt+1');
    expect(entry('tasks')?.getAttribute('aria-keyshortcuts')).toBe('Alt+3');
  });

  it('puts a running dot under a module with a window, not under the others', () => {
    const { entry } = renderDock();
    expect(entry('tasks')?.getAttribute('data-mark')).toBe('front');
    expect(entry('tasks')?.querySelector('.wb-running')).not.toBeNull();
    expect(entry('home')?.querySelector('.wb-running')).toBeNull();
  });

  it('opens on a click, in a new window on Shift-click and middle click', () => {
    const { entry, onOpen } = renderDock();
    fireEvent.click(entry('home') as HTMLElement);
    expect(onOpen).toHaveBeenLastCalledWith('home', false);
    fireEvent.click(entry('home') as HTMLElement, { shiftKey: true });
    expect(onOpen).toHaveBeenLastCalledWith('home', true);
    fireEvent(
      entry('home') as HTMLElement,
      new MouseEvent('auxclick', { button: 1, bubbles: true })
    );
    expect(onOpen).toHaveBeenLastCalledWith('home', true);
  });

  it('preloads after a rest on an icon, and not when the pointer leaves first', () => {
    vi.useFakeTimers();
    const { entry, onPreload } = renderDock();
    fireEvent.pointerEnter(entry('tasks') as HTMLElement);
    vi.advanceTimersByTime(PRELOAD_REST_MS - 1);
    expect(onPreload).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onPreload).toHaveBeenCalledWith('tasks');
    fireEvent.pointerEnter(entry('home') as HTMLElement);
    fireEvent.pointerLeave(entry('home') as HTMLElement);
    vi.advanceTimersByTime(PRELOAD_REST_MS * 2);
    expect(onPreload).toHaveBeenCalledTimes(1);
  });

  it('shows a window put away as a tile in the right part and restores it', () => {
    const { container, onRestore } = renderDock({
      away: [AWAY],
      windowCount: 3,
    });
    const tile = container.querySelector<HTMLElement>('[data-wb-away="p9"]');
    expect(tile).not.toBeNull();
    // A tile is not a launch entry: kit-check presses every one of those.
    expect(tile?.hasAttribute('data-kit-launch')).toBe(false);
    fireEvent.click(tile as HTMLElement);
    expect(onRestore).toHaveBeenCalledWith(AWAY, tile);
  });

  it('shows every window from the stack, with the window count', () => {
    const { container, onOverview } = renderDock({ windowCount: 3 });
    const stack = container.querySelector<HTMLElement>('[data-wb-stack]');
    expect(stack?.textContent).toContain('3');
    fireEvent.click(stack as HTMLElement);
    expect(onOverview).toHaveBeenCalledOnce();
  });

  it('holds the modules that do not fit in a tray', () => {
    const ids = Array.from({ length: 24 }, (_, index) => `mod-${index}`);
    const { container, onPopup } = renderDock({
      groups: [{ id: 'start', ids }],
      width: 760,
    });
    const tray = container.querySelector<HTMLElement>('.wb-tray-button');
    expect(tray).not.toBeNull();
    expect(
      container.querySelectorAll('.wb-dock [data-kit-launch]').length
    ).toBeLessThan(24);
    fireEvent.click(tray as HTMLElement);
    expect(onPopup).toHaveBeenCalledWith({ kind: 'tray' });
  });

  it('lists the tray rows while the tray is open', () => {
    const ids = Array.from({ length: 24 }, (_, index) => `mod-${index}`);
    const { container } = renderDock({
      groups: [{ id: 'start', ids }],
      width: 760,
      popup: { kind: 'tray' },
    });
    expect(
      container.querySelectorAll('.wb-tray [data-kit-launch]').length
    ).toBeGreaterThan(0);
  });
});

describe('Werkbank phone bar', () => {
  it('draws a bottom bar with Search, New and the exit, and no dock', () => {
    const { container, entry, onSearch, onCreate, onExit } = renderDock({
      phone: true,
      width: 390,
    });
    expect(container.querySelector('.wb-dock')).toBeNull();
    expect(entry('mail')?.getAttribute('data-shape')).toBe('phone');
    const buttons = container.querySelectorAll<HTMLElement>('.wb-command');
    expect(buttons).toHaveLength(3);
    fireEvent.click(buttons[0] as HTMLElement);
    fireEvent.click(buttons[1] as HTMLElement);
    fireEvent.click(buttons[2] as HTMLElement);
    expect(onSearch).toHaveBeenCalledOnce();
    expect(onCreate).toHaveBeenCalledOnce();
    expect(onExit).toHaveBeenCalledOnce();
  });
});
