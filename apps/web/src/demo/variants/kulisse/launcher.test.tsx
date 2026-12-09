/**
 * The dock, driven as a person would: click, Shift-click, middle click, rest
 * the pointer, the window marks, the hover label and the phone bar.
 */
import { cleanup, fireEvent, render } from '@solidjs/testing-library';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { VariantNavMessage } from '../frame-messages';
import { VARIANT_NAV } from '../frame-messages';
import {
  DOCK_HIDE_MS,
  Launcher,
  type LauncherProps,
  PRELOAD_REST_MS,
} from './launcher';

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

function renderDock(patch: Partial<LauncherProps> = {}) {
  const handlers = {
    onOpen: vi.fn(),
    onPreload: vi.fn(),
    onSearch: vi.fn(),
    onCreate: vi.fn(),
    onExit: vi.fn(),
    onTip: vi.fn(),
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
      hideDock={false}
      {...handlers}
      {...patch}
    />
  ));
  const entry = (id: string) =>
    view.container.querySelector<HTMLElement>(`[data-kit-launch="${id}"]`);
  return { ...handlers, entry, container: view.container };
}

describe('Kulisse dock', () => {
  it('lists the modules, marks the one in front and shows the unread count', () => {
    const { entry } = renderDock();
    expect(entry('mail')?.getAttribute('aria-current')).toBe('page');
    expect(entry('home')?.getAttribute('aria-current')).toBeNull();
    expect(entry('mail')?.getAttribute('data-kind')).toBe('macro');
    expect(entry('mail')?.querySelector('.ku-count')?.textContent).toBe('4');
    expect(entry('tasks')?.getAttribute('data-mark')).toBe('front');
    expect(entry('tasks')?.getAttribute('aria-keyshortcuts')).toBe('Alt+3');
  });

  it('opens a module on a click and a new window on Shift or a middle click', () => {
    const { entry, onOpen } = renderDock();
    fireEvent.click(entry('home') as HTMLElement);
    expect(onOpen).toHaveBeenLastCalledWith('home', false);
    fireEvent.click(entry('home') as HTMLElement, { shiftKey: true });
    expect(onOpen).toHaveBeenLastCalledWith('home', true);
    fireEvent(
      entry('tasks') as HTMLElement,
      new MouseEvent('auxclick', { button: 1, bubbles: true, cancelable: true })
    );
    expect(onOpen).toHaveBeenLastCalledWith('tasks', true);
    expect(onOpen).toHaveBeenCalledTimes(3);
  });

  it('loads a module’s code only after the pointer rested on it', () => {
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

  it('names an entry and its Alt number on hover, and clears it on leave', () => {
    const { entry, onTip } = renderDock();
    fireEvent.pointerEnter(entry('mail') as HTMLElement);
    expect(onTip).toHaveBeenLastCalledWith(
      expect.objectContaining({ hint: 'Alt+2', side: 'top' })
    );
    fireEvent.pointerLeave(entry('mail') as HTMLElement);
    expect(onTip).toHaveBeenLastCalledWith(undefined);
  });

  it('runs Search and New, and has no exit button beside them on desktop', () => {
    const { container, onSearch, onCreate } = renderDock();
    const buttons = [...container.querySelectorAll<HTMLElement>('.ku-command')];
    expect(buttons).toHaveLength(2);
    fireEvent.click(buttons[0] as HTMLElement);
    fireEvent.click(buttons[1] as HTMLElement);
    expect(onSearch).toHaveBeenCalledOnce();
    expect(onCreate).toHaveBeenCalledOnce();
    expect(container.querySelector('.ku-exit')).toBeNull();
  });

  it('is a bar with Search, New and the way back to Macro on a phone', () => {
    const { container, onExit, onCreate, onTip, entry } = renderDock({
      phone: true,
    });
    const commands = [
      ...container.querySelectorAll<HTMLElement>('.ku-command'),
    ];
    // Search, New and the exit: New is on a phone too.
    expect(commands).toHaveLength(3);
    fireEvent.click(commands[1] as HTMLElement);
    expect(onCreate).toHaveBeenCalledOnce();
    expect(
      container.querySelector('.ku-launcher')?.hasAttribute('data-phone')
    ).toBe(true);
    fireEvent.click(container.querySelector('.ku-exit') as HTMLElement);
    expect(onExit).toHaveBeenCalledOnce();
    fireEvent.pointerEnter(entry('mail') as HTMLElement);
    expect(onTip).not.toHaveBeenCalled();
  });

  it('slides away when it auto-hides and comes back for the pointer', () => {
    vi.useFakeTimers();
    const { container } = renderDock({ hideDock: true });
    const nav = container.querySelector('.ku-launcher') as HTMLElement;
    expect(nav.hasAttribute('data-hidden')).toBe(true);
    fireEvent.pointerEnter(
      container.querySelector('.ku-dock-handle') as HTMLElement
    );
    expect(nav.hasAttribute('data-hidden')).toBe(false);
    fireEvent.pointerLeave(nav);
    vi.advanceTimersByTime(DOCK_HIDE_MS);
    expect(nav.hasAttribute('data-hidden')).toBe(true);
  });

  it('keeps its zone empty: only the handle in it is a hit area', () => {
    const { container } = renderDock({ hideDock: true });
    const zone = container.querySelector('.ku-dock-zone') as HTMLElement;
    expect([...zone.children].map((child) => child.className)).toEqual([
      'ku-dock-handle',
    ]);
  });
});
