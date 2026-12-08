/**
 * The launcher, driven as a person would: click, Shift-click, middle click,
 * rest the pointer, the window marks and the brand that collapses it.
 */
import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Launcher, type LauncherProps, PRELOAD_DELAY_MS } from './launcher';
import { tabMeta, type WtTabGroup } from './tabs';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const GROUPS: WtTabGroup[] = [
  { id: 'start', ids: ['home'] },
  { id: 'communication', ids: ['mail', 'channels'] },
  { id: 'native', ids: ['board', 'notes'] },
];

function renderRail(patch: Partial<LauncherProps> = {}) {
  const handlers = {
    onToggleRail: vi.fn(),
    onTab: vi.fn(),
    onPreload: vi.fn(),
    onSearch: vi.fn(),
    onNew: vi.fn(),
    onPalette: vi.fn(),
    onSettings: vi.fn(),
    onHistory: vi.fn(),
    onExit: vi.fn(),
  };
  render(() => (
    <Launcher
      groups={GROUPS}
      active="mail"
      split={null}
      unread={{ mail: { has: true, count: 3 }, channels: { has: true } }}
      mode="expanded"
      branded={false}
      assistant={<span />}
      {...handlers}
      {...patch}
    />
  ));
  return handlers;
}

const tab = (name: string) => screen.getByRole('button', { name });
/** A module's button, by Macro's own name for it. */
const moduleTab = (id: string) => tab(tabMeta(id).label());

describe('Launcher', () => {
  it('lists the tabs in their groups, the one in front marked', () => {
    renderRail();
    expect(moduleTab('mail').getAttribute('aria-current')).toBe('page');
    expect(moduleTab('home').getAttribute('aria-current')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Communication' })).toBeTruthy();
    expect(
      screen.getByRole('heading', { name: 'Warmthunder views' })
    ).toBeTruthy();
    expect(moduleTab('mail').textContent).toContain('3');
    expect(moduleTab('mail').title).toContain('Alt 2');
  });

  it('shows Macro’s marks: the call on Chat over its number, the next meeting', () => {
    renderRail({
      unread: {
        channels: { has: true, count: 17, activeCall: true },
        mail: { has: true, count: 3, badge: 'Now' },
      },
    });
    const chat = moduleTab('channels');
    expect(chat.querySelector('.wt-tab-call')).toBeTruthy();
    expect(chat.querySelector('.wt-tab-unread')).toBeNull();
    expect(chat.title).toContain('Active call');
    expect(moduleTab('mail').querySelector('.wt-tab-unread')?.textContent).toBe(
      'Now'
    );
    expect(moduleTab('mail').title).toContain('Next meeting: Now');
  });

  it('keeps the kit’s views pinned below the scrolling modules', () => {
    renderRail({ active: 'notes' });
    const list = document.querySelector('.wt-tab-list');
    const pinned = document.querySelector('.wt-tab-pinned');
    expect(list?.querySelector('[data-wt-tab="mail"]')).toBeTruthy();
    expect(list?.querySelector('[data-wt-tab="board"]')).toBeNull();
    expect(pinned?.querySelector('[data-wt-tab="board"]')).toBeTruthy();
    expect(tab('Notes').getAttribute('aria-current')).toBe('page');
    expect(tab('Notes').title).toContain('Alt 5');
  });

  it('opens a tab on click and beside on Shift-click', () => {
    const handlers = renderRail();
    fireEvent.click(tab('Task board'));
    expect(handlers.onTab).toHaveBeenLastCalledWith('board', {
      split: false,
      from: expect.objectContaining({ left: 0, top: 0 }),
    });
    fireEvent.click(tab('Notes'), { shiftKey: true });
    expect(handlers.onTab).toHaveBeenLastCalledWith('notes', {
      split: true,
      from: expect.objectContaining({ left: 0, top: 0 }),
    });
  });

  it('marks each module’s windows on the window desktop', () => {
    renderRail({
      marks: {
        mail: { state: 'front', count: 2, panes: ['a', 'b'] },
        channels: { state: 'min', count: 1, panes: ['c'] },
      },
    });
    // The window state is in each entry's name, not only its tooltip.
    const mailTab = screen.getByRole('button', { name: /2 windows open/ });
    const chatTab = screen.getByRole('button', {
      name: /1 window minimized/,
    });
    expect(mailTab.getAttribute('data-wt-tab')).toBe('mail');
    expect(chatTab.getAttribute('data-wt-tab')).toBe('channels');
    const mail = mailTab.querySelector('.wt-tab-run');
    expect(mail?.getAttribute('data-state')).toBe('front');
    expect(mail?.getAttribute('data-count')).toBe('2');
    expect(mailTab.title).toContain('2 windows open');
    const chat = chatTab.querySelector('.wt-tab-run');
    expect(chat?.getAttribute('data-state')).toBe('min');
    expect(chat?.hasAttribute('data-count')).toBe(false);
    expect(chatTab.title).toContain('1 window minimized');
    expect(moduleTab('home').querySelector('.wt-tab-run')).toBeNull();
    expect(mailTab.getAttribute('data-run')).toBe('front');
  });

  it('opens a new window on a middle click, only on the window desktop', () => {
    const handlers = renderRail();
    fireEvent(
      moduleTab('home'),
      new MouseEvent('auxclick', { bubbles: true, button: 1 })
    );
    expect(handlers.onTab).not.toHaveBeenCalled();
    cleanup();
    const desk = renderRail({ marks: {} });
    // The middle press itself is held back, so no autoscroll starts.
    const press = new MouseEvent('mousedown', {
      bubbles: true,
      cancelable: true,
      button: 1,
    });
    fireEvent(moduleTab('home'), press);
    expect(press.defaultPrevented).toBe(true);
    fireEvent(
      moduleTab('home'),
      new MouseEvent('auxclick', { bubbles: true, button: 1 })
    );
    expect(desk.onTab).toHaveBeenLastCalledWith('home', {
      split: false,
      newWindow: true,
      from: expect.objectContaining({ left: 0, top: 0 }),
    });
  });

  it('toggles the overview from its row, only where there is one', () => {
    renderRail();
    expect(screen.queryByRole('button', { name: /All windows/ })).toBeNull();
    cleanup();
    const onOverview = vi.fn();
    renderRail({ marks: {}, overview: true, onOverview });
    const row = screen.getByRole('button', { name: /All windows/ });
    expect(row.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(row);
    expect(onOverview).toHaveBeenCalledTimes(1);
  });

  it('loads a module’s code once the pointer rests on it', () => {
    vi.useFakeTimers();
    const handlers = renderRail();
    fireEvent.pointerEnter(moduleTab('home'));
    vi.advanceTimersByTime(PRELOAD_DELAY_MS - 1);
    expect(handlers.onPreload).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(handlers.onPreload).toHaveBeenCalledWith('home');
    // Passing over a tab loads nothing; a native view has no code to load.
    fireEvent.pointerEnter(moduleTab('channels'));
    fireEvent.pointerLeave(moduleTab('channels'));
    fireEvent.pointerEnter(tab('Task board'));
    vi.advanceTimersByTime(PRELOAD_DELAY_MS * 2);
    expect(handlers.onPreload).toHaveBeenCalledTimes(1);
  });

  it('shows only the tabs the introduction has brought in', () => {
    renderRail({ revealed: ['home'] });
    expect(moduleTab('home')).toBeTruthy();
    expect(
      screen.queryByRole('button', { name: tabMeta('mail').label() })
    ).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Communication' })).toBeNull();
  });

  it('collapses from the brand and reaches Search, New and the rest', () => {
    const handlers = renderRail();
    fireEvent.click(tab('Collapse the rail'));
    expect(handlers.onToggleRail).toHaveBeenCalledTimes(1);
    fireEvent.click(tab('Search'));
    fireEvent.click(tab('New'));
    fireEvent.click(tab('Back to Macro'));
    expect(handlers.onSearch).toHaveBeenCalledTimes(1);
    expect(handlers.onNew).toHaveBeenCalledTimes(1);
    expect(handlers.onExit).toHaveBeenCalledTimes(1);
  });

  it('shows a tablet’s icon rail and its full rail over the stage', () => {
    renderRail({ mode: 'collapsed' });
    const rail = screen.getByRole('navigation');
    expect(rail.hasAttribute('data-collapsed')).toBe(true);
    fireEvent.click(tab('Expand the rail'));
    cleanup();
    const handlers = renderRail({ mode: 'overlay' });
    const overlay = screen.getByRole('navigation');
    expect(overlay.getAttribute('data-mode')).toBe('overlay');
    expect(overlay.hasAttribute('data-collapsed')).toBe(false);
    fireEvent.click(tab('Collapse the rail'));
    expect(handlers.onToggleRail).toHaveBeenCalledTimes(1);
  });
});
