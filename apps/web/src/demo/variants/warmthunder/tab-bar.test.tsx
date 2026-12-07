/**
 * The phone's tab bar and More sheet, driven as a person would: tap a tab,
 * tap More, pick from the sheet.
 */
import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MoreList, type MoreListProps, TabBar } from './tab-bar';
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
      moreOpen={false}
      onTab={onTab}
      onMore={onMore}
    />
  ));
  return { onTab, onMore };
}

describe('TabBar', () => {
  it('holds four tabs and More, the one in front marked', () => {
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
    const more = button('More');
    expect(more.getAttribute('aria-haspopup')).toBe('dialog');
    expect(more.hasAttribute('data-active')).toBe(false);
    fireEvent.click(more);
    expect(onMore).toHaveBeenCalledTimes(1);
  });

  it('marks More while the tab in front is not in the bar', () => {
    renderBar('board');
    expect(button('More').hasAttribute('data-active')).toBe(true);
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
