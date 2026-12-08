/**
 * The phone's tab bar and Windows sheet, driven as a person would: tap a
 * tab, tap Windows, pick or close a window, pick from the sheet.
 */
import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  MoreList,
  type MoreListProps,
  MoreSheet,
  SHEET_DISMISS_PX,
  sheetDragCloses,
  TabBar,
} from './tab-bar';
import { tabMeta, type WtTabGroup } from './tabs';

afterEach(cleanup);

const GROUPS: WtTabGroup[] = [
  { id: 'start', ids: ['home'] },
  { id: 'communication', ids: ['mail', 'channels', 'calls'] },
  { id: 'planning', ids: ['calendar', 'tasks'] },
  { id: 'native', ids: ['board', 'notes'] },
];

const button = (name: string) => screen.getByRole('button', { name });
const moduleButton = (id: string) => button(tabMeta(id).label());

function renderBar(active = 'mail') {
  const onTab = vi.fn();
  const onMore = vi.fn();
  render(() => (
    <TabBar
      tabs={['home', 'mail', 'channels', 'tasks']}
      active={active}
      unread={{ mail: { has: true, count: 3 } }}
      windowCount={2}
      moreOpen={false}
      onTab={onTab}
      onMore={onMore}
    />
  ));
  return { onTab, onMore };
}

describe('TabBar', () => {
  it('holds four tabs and Windows, the one in front marked', () => {
    const { onTab, onMore } = renderBar();
    const items = screen.getAllByRole('button');
    expect(items.map((item) => item.dataset.wtTab ?? 'more')).toEqual([
      'home',
      'mail',
      'channels',
      'tasks',
      'more',
    ]);
    expect(moduleButton('mail').getAttribute('aria-current')).toBe('page');
    expect(moduleButton('mail').textContent).toContain('3');
    fireEvent.click(moduleButton('tasks'));
    expect(onTab).toHaveBeenCalledWith('tasks');
    const more = button('Windows, 2 open');
    expect(more.textContent).toContain('2');
    expect(more.getAttribute('aria-haspopup')).toBe('dialog');
    expect(more.hasAttribute('data-active')).toBe(false);
    fireEvent.click(more);
    expect(onMore).toHaveBeenCalledTimes(1);
  });

  it('marks Windows while the tab in front is not in the bar', () => {
    renderBar('board');
    expect(button('Windows, 2 open').hasAttribute('data-active')).toBe(true);
  });
});

describe('MoreList', () => {
  function renderList() {
    const handlers = {
      onTab: vi.fn(),
      onSearch: vi.fn(),
      onNew: vi.fn(),
      onAssistant: vi.fn(),
      onSettings: vi.fn(),
      onHistory: vi.fn(),
      onExit: vi.fn(),
    } satisfies Partial<MoreListProps>;
    render(() => (
      <MoreList
        groups={GROUPS}
        active="calls"
        unread={{}}
        assistant="Kira (AI)"
        {...handlers}
      />
    ));
    return handlers;
  }

  it('shows the open windows as cards, the one showing marked, and closes one', () => {
    const onTab = vi.fn();
    const onCloseWindow = vi.fn();
    render(() => (
      <MoreList
        groups={GROUPS}
        active="board"
        unread={{}}
        assistant="Kira (AI)"
        windows={['board', 'mail']}
        onCloseWindow={onCloseWindow}
        onTab={onTab}
        onSearch={vi.fn()}
        onNew={vi.fn()}
        onAssistant={vi.fn()}
        onSettings={vi.fn()}
        onHistory={vi.fn()}
        onExit={vi.fn()}
      />
    ));
    const cards = screen.getByRole('region', { name: 'Open windows' });
    const opens = [...cards.querySelectorAll('.wt-window-card-open')];
    expect(opens.map((each) => each.textContent)).toEqual([
      `${tabMeta('board').label()}Showing`,
      tabMeta('mail').label(),
    ]);
    expect(opens[0]?.getAttribute('aria-current')).toBe('page');
    fireEvent.click(opens[1]!);
    expect(onTab).toHaveBeenCalledWith('mail');
    fireEvent.click(button(`Close ${tabMeta('mail').label()}`));
    expect(onCloseWindow).toHaveBeenCalledWith('mail');
  });

  it('lists every tab in its group', () => {
    const handlers = renderList();
    for (const group of GROUPS)
      for (const id of group.ids) expect(moduleButton(id)).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Planning' })).toBeTruthy();
    expect(moduleButton('calls').getAttribute('aria-current')).toBe('page');
    fireEvent.click(button('Task board'));
    expect(handlers.onTab).toHaveBeenCalledWith('board');
  });

  it('reaches Search, New, the assistant, Settings, History and the way out', () => {
    const handlers = renderList();
    fireEvent.click(button('Search'));
    fireEvent.click(button('New'));
    fireEvent.click(button('Kira (AI)'));
    fireEvent.click(button('Settings'));
    fireEvent.click(button('History'));
    fireEvent.click(button('Back to Macro'));
    for (const handler of [
      handlers.onSearch,
      handlers.onNew,
      handlers.onAssistant,
      handlers.onSettings,
      handlers.onHistory,
      handlers.onExit,
    ])
      expect(handler).toHaveBeenCalledTimes(1);
  });
});

describe('MoreSheet drag', () => {
  it('closes past the threshold or on a flick, else snaps back', () => {
    expect(sheetDragCloses(SHEET_DISMISS_PX, 0)).toBe(true);
    expect(sheetDragCloses(SHEET_DISMISS_PX - 1, 0.1)).toBe(false);
    expect(sheetDragCloses(30, 1)).toBe(true);
    expect(sheetDragCloses(10, 2)).toBe(false);
  });

  function renderSheet() {
    // jsdom has no modal dialogs or pointer capture.
    HTMLDialogElement.prototype.showModal ??= function (
      this: HTMLDialogElement
    ) {
      this.setAttribute('open', '');
    };
    HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
      this.removeAttribute('open');
    };
    HTMLElement.prototype.setPointerCapture ??= () => {};
    const onClose = vi.fn();
    const noop = () => {};
    const { container } = render(() => (
      <MoreSheet
        open
        onClose={onClose}
        groups={GROUPS}
        active="mail"
        unread={{}}
        assistant="Assistant"
        onTab={noop}
        onSearch={noop}
        onNew={noop}
        onAssistant={noop}
        onSettings={noop}
        onHistory={noop}
        onExit={noop}
      />
    ));
    const grab = container.querySelector<HTMLElement>('.wt-more-grab');
    const sheet = container.querySelector<HTMLElement>('dialog');
    if (!grab || !sheet) throw new Error('sheet not rendered');
    return { grab, sheet, onClose };
  }

  /** jsdom has no PointerEvent: a mouse event with the pointer's fields. */
  function pointer(target: HTMLElement, type: string, y: number, at: number) {
    const event = new MouseEvent(type, {
      bubbles: true,
      button: 0,
      clientY: y,
    });
    Object.defineProperties(event, {
      pointerId: { value: 1 },
      isPrimary: { value: true },
      timeStamp: { value: at },
    });
    target.dispatchEvent(event);
  }

  function drag(grab: HTMLElement, to: number, ms: number) {
    pointer(grab, 'pointerdown', 100, 0);
    pointer(grab, 'pointermove', 100 + to, ms);
  }

  it('follows the finger and closes when dragged far enough', () => {
    const { grab, sheet, onClose } = renderSheet();
    drag(grab, 140, 400);
    expect(sheet.style.transform).toBe('translateY(140px)');
    pointer(grab, 'pointerup', 240, 420);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(sheet.style.transform).toBe('');
  });

  it('snaps back after a short, slow drag or a cancelled one', () => {
    const { grab, sheet, onClose } = renderSheet();
    drag(grab, 40, 400);
    pointer(grab, 'pointerup', 140, 800);
    expect(sheet.style.transform).toBe('');
    drag(grab, 200, 100);
    pointer(grab, 'pointercancel', 300, 120);
    expect(onClose).not.toHaveBeenCalled();
  });
});
