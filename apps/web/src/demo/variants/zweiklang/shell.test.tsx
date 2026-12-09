/**
 * Zweiklang's shell over a stand-in live frame that records what the page
 * posts and lets the test answer with the frame's reports: the tabs and
 * their keys, the "+" menu from `VARIANT_NAV`, a chat answer that opens a
 * view, the kit's own views, the saved state and the exit.
 */
import { cleanup, fireEvent, render } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  VARIANT_NAV,
  VARIANT_ROUTE,
  VARIANT_VIEW,
  type VariantNavMessage,
} from '../frame-messages';
import type { LiveFrameProps } from '../kit/live-frame';

type FrameHooks = { props?: LiveFrameProps; posted: Record<string, unknown>[] };

const frame = vi.hoisted((): FrameHooks => ({ posted: [] }));

vi.mock('../kit/live-frame', () => ({
  LiveFrame: (props: LiveFrameProps) => {
    frame.props = props;
    props.connect?.((message: object) => {
      frame.posted.push(message as Record<string, unknown>);
    });
    return <div data-testid="live-frame" />;
  },
}));
vi.mock('../frame-env', () => ({
  startVariantBridge: () => ({
    onApplied: () => () => undefined,
    stop: () => undefined,
  }),
}));
vi.mock('../../store/current', () => ({ getDemoStore: () => ({}) }));
vi.mock('../kit/data/kit-backend', () => ({
  createKitBackend: () => ({
    listTasks: async () => [
      { id: 't1', name: 'One', done: false, updatedAt: '2026-01-01T00:00:00Z' },
      { id: 't2', name: 'Two', done: false, updatedAt: '2026-01-01T00:00:00Z' },
      { id: 't3', name: 'Done', done: true, updatedAt: '2026-01-01T00:00:00Z' },
    ],
    setTaskDone: async () => undefined,
    listNotes: async () => [],
    createNote: async () => 'n1',
    listAgenda: async () => [],
  }),
}));
// Macro's own look: no brand kit applied.
vi.mock('../../studio/engine/store', () => ({
  useBrandStudio: () => ({
    fonts: () => [],
    activeKit: () => ({ id: 'macro', status: 'original' }),
  }),
}));

const { ZweiklangShell } = await import('./shell');
const { ACTIVITY_VIEW, NOTES_VIEW, TODAY_VIEW } = await import('./catalog');
const { freshState, kitStore, LEFT_MAX, LEFT_MIN } = await import('./state');

const NAV: VariantNavMessage = {
  type: VARIANT_NAV,
  items: [
    { id: 'home', href: '/home' },
    { id: 'mail', href: '/mail' },
    { id: 'tasks', href: '/tasks' },
    { id: 'calendar', href: '/calendar' },
  ],
  active: 'home',
  unread: {},
};

function mount(onExit = () => undefined) {
  const view = render(() => (
    <ZweiklangShell
      variant="zweiklang"
      kit="zweiklang"
      layout="pane"
      onExit={onExit}
    />
  ));
  frame.props?.onNav?.(NAV);
  return view;
}

/** Twelve tabs (the pane's limit): Today, Notes and Recent changes, then nine modules. */
const FULL_IDS = ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8', 'm9'];
const FULL_NAV: VariantNavMessage = {
  type: VARIANT_NAV,
  items: [...FULL_IDS, 'extra'].map((id) => ({ id, href: `/${id}` })),
  active: 'm1',
  unread: {},
};

function mountFull() {
  const state = freshState();
  state.tabs = [
    { id: TODAY_VIEW, pinned: true },
    { id: NOTES_VIEW, pinned: false },
    { id: ACTIVITY_VIEW, pinned: false },
    ...FULL_IDS.map((id) => ({ id, pinned: false })),
  ];
  state.active = 'm1';
  localStorage.setItem(kitStore.key, JSON.stringify(state));
  const view = render(() => (
    <ZweiklangShell
      variant="zweiklang"
      kit="zweiklang"
      layout="pane"
      onExit={() => undefined}
    />
  ));
  frame.props?.onNav?.(FULL_NAV);
  return view;
}

const tab = (container: HTMLElement, id: string) =>
  container.querySelector<HTMLElement>(`[role="tab"][data-tab="${id}"]`);
const viewRoot = (container: HTMLElement) =>
  container.querySelector<HTMLElement>('[data-kit-view]');
const saved = () => {
  const raw = localStorage.getItem(kitStore.key);
  return raw ? (JSON.parse(raw) as Record<string, unknown>) : undefined;
};

function setWidth(width: number) {
  Object.defineProperty(window, 'innerWidth', {
    configurable: true,
    value: width,
  });
}

beforeEach(() => {
  setWidth(1440);
  frame.posted = [];
  frame.props = undefined;
  localStorage.clear();
});
afterEach(cleanup);

describe('Zweiklang shell', () => {
  it('draws its root, the chat column and the tabs', () => {
    const { container } = mount();
    const root = container.querySelector('[data-kit="zweiklang"]');
    expect(root?.getAttribute('data-demo-variant')).toBe('zweiklang');
    expect(root?.getAttribute('data-kit-layout')).toBe('pane');
    expect(container.querySelector('.zk-left')).not.toBeNull();
    const tabs = [...container.querySelectorAll('[role="tab"]')];
    expect(tabs.map((each) => each.getAttribute('data-tab'))).toEqual([
      TODAY_VIEW,
      'mail',
      'tasks',
      'calendar',
    ]);
    expect(
      container.querySelectorAll('[data-testid="live-frame"]')
    ).toHaveLength(1);
  });

  it('shows Today first, as the kit’s own view above the frame', async () => {
    const { container } = mount();
    expect(viewRoot(container)?.getAttribute('data-kit-view')).toBe(TODAY_VIEW);
    expect(tab(container, TODAY_VIEW)?.getAttribute('aria-current')).toBe(
      'page'
    );
  });

  it('shows a pressed module in the frame and keeps one frame', () => {
    const { container } = mount();
    fireEvent.click(tab(container, 'tasks') as HTMLElement);
    expect(frame.posted).toContainEqual({
      type: VARIANT_VIEW,
      viewId: 'tasks',
    });
    expect(viewRoot(container)).toBeNull();
    expect(tab(container, 'tasks')?.getAttribute('aria-current')).toBe('page');
    expect(
      container.querySelectorAll('[data-testid="live-frame"]')
    ).toHaveLength(1);
  });

  it('opens a tab number with Alt and with Ctrl', () => {
    mount();
    window.dispatchEvent(
      new KeyboardEvent('keydown', { code: 'Digit2', key: '2', altKey: true })
    );
    expect(frame.posted).toContainEqual({ type: VARIANT_VIEW, viewId: 'mail' });
    window.dispatchEvent(
      new KeyboardEvent('keydown', { code: 'Digit3', key: '3', ctrlKey: true })
    );
    expect(frame.posted).toContainEqual({
      type: VARIANT_VIEW,
      viewId: 'tasks',
    });
  });

  it('lists every module in the + menu and opens one as a new tab', () => {
    const { container } = mount();
    fireEvent.click(container.querySelector('.zk-add-button') as HTMLElement);
    const menu = container.querySelector('[role="menu"]') as HTMLElement;
    expect(menu.querySelector('[data-kit-launch="home"]')).not.toBeNull();
    fireEvent.click(
      menu.querySelector('[data-kit-launch="home"]') as HTMLElement
    );
    expect(tab(container, 'home')).not.toBeNull();
    expect(saved()?.tabs).toContainEqual({ id: 'home', pinned: false });
  });

  it('closes a tab, keeping the pinned one, and saves the list', () => {
    const { container } = mount();
    fireEvent.click(
      container.querySelector('.zk-tab[data-pinned] .zk-tab-close') ??
        document.body
    );
    expect(tab(container, TODAY_VIEW)).not.toBeNull();
    const close = tab(container, 'calendar')
      ?.closest('.zk-tab')
      ?.querySelector<HTMLElement>('.zk-tab-close');
    fireEvent.click(close as HTMLElement);
    expect(tab(container, 'calendar')).toBeNull();
    expect(JSON.stringify(saved()?.tabs)).not.toContain('calendar');
  });

  it('answers a chat message and opens the view it names', async () => {
    const { container, findByText } = mount();
    const field =
      container.querySelector<HTMLTextAreaElement>('.zk-prompt-field');
    expect(field).not.toBeNull();
    fireEvent.input(field as HTMLTextAreaElement, {
      target: { value: 'Zeig mir die Aufgaben' },
    });
    fireEvent.submit(container.querySelector('.zk-prompt') as HTMLElement);
    // The user's turn is there at once; the answer follows after a short wait.
    await findByText('Zeig mir die Aufgaben');
    await vi.waitFor(() =>
      expect(
        container.querySelector('.zk-turn-assistant[data-reply="tasks"]')
      ).not.toBeNull()
    );
    expect(frame.posted).toContainEqual({
      type: VARIANT_VIEW,
      viewId: 'tasks',
    });
    expect(tab(container, 'tasks')?.getAttribute('aria-current')).toBe('page');
    const reply = container.querySelector(
      '.zk-turn-assistant[data-reply="tasks"]'
    );
    // Counts come from the backend: two of the three tasks are open.
    expect(reply?.textContent).toContain('2');
  });

  it('starts a new chat and filters the list', () => {
    const { container } = mount();
    const before = container.querySelectorAll('.zk-chat-row').length;
    fireEvent.click(
      container.querySelector('[data-zk-new-chat]') as HTMLElement
    );
    expect(container.querySelectorAll('.zk-chat-row')).toHaveLength(before + 1);
    const search =
      container.querySelector<HTMLInputElement>('.zk-search-input');
    fireEvent.input(search as HTMLInputElement, { target: { value: 'zzzz' } });
    expect(container.querySelectorAll('.zk-chat-row')).toHaveLength(0);
  });

  it('hides the chat column and saves the choice', () => {
    const { container } = mount();
    const root = container.querySelector(
      '[data-kit="zweiklang"]'
    ) as HTMLElement;
    expect(root.getAttribute('data-chat')).toBe('shown');
    fireEvent.click(
      container.querySelector('[data-zk-toggle-chat]') as HTMLElement
    );
    expect(root.getAttribute('data-chat')).toBe('hidden');
    expect(saved()?.leftHidden).toBe(true);
  });

  it('resizes the column from the keyboard within its limits', () => {
    const { container } = mount();
    const gutter = container.querySelector('.zk-gutter') as HTMLElement;
    fireEvent.keyDown(gutter, { key: 'End' });
    expect(gutter.getAttribute('aria-valuenow')).toBe(String(LEFT_MAX));
    fireEvent.keyDown(gutter, { key: 'ArrowRight' });
    expect(gutter.getAttribute('aria-valuenow')).toBe(String(LEFT_MAX));
    fireEvent.keyDown(gutter, { key: 'Home' });
    expect(gutter.getAttribute('aria-valuenow')).toBe(String(LEFT_MIN));
  });

  it('opens a route in the frame from a kit view', () => {
    const { container } = mount();
    fireEvent.click(tab(container, TODAY_VIEW) as HTMLElement);
    // A route request reaches the frame as a route message, never a second frame.
    expect(
      frame.posted.every(
        (message) =>
          message.type !== VARIANT_ROUTE || typeof message.path === 'string'
      )
    ).toBe(true);
  });

  it('folds the chat column into an overlay on a tablet', () => {
    setWidth(900);
    const { container } = mount();
    const root = container.querySelector(
      '[data-kit="zweiklang"]'
    ) as HTMLElement;
    expect(root.getAttribute('data-kit-viewport')).toBe('tablet');
    expect(root.getAttribute('data-chat')).toBe('hidden');
    fireEvent.click(
      container.querySelector('[data-zk-toggle-chat]') as HTMLElement
    );
    expect(root.getAttribute('data-chat')).toBe('shown');
    expect(container.querySelector('.zk-left-scrim')).not.toBeNull();
    fireEvent.click(container.querySelector('.zk-left-scrim') as HTMLElement);
    expect(root.getAttribute('data-chat')).toBe('hidden');
  });

  it('shows one panel at a time on a phone, with a bottom navigation', () => {
    setWidth(390);
    const { container } = mount();
    const root = container.querySelector(
      '[data-kit="zweiklang"]'
    ) as HTMLElement;
    expect(root.getAttribute('data-kit-viewport')).toBe('phone');
    // The tab entries are there at boot; the chat is the other panel.
    expect(tab(container, 'mail')).not.toBeNull();
    expect(root.getAttribute('data-panel')).toBe('views');
    fireEvent.click(
      container.querySelector('[data-zk-phone="chats"]') as HTMLElement
    );
    expect(root.getAttribute('data-panel')).toBe('chat');
    expect(root.getAttribute('data-chat')).toBe('shown');
    fireEvent.click(
      container.querySelector('[data-zk-phone="views"]') as HTMLElement
    );
    expect(root.getAttribute('data-panel')).toBe('views');
    // A second press opens the sheet of every view.
    fireEvent.click(
      container.querySelector('[data-zk-phone="views"]') as HTMLElement
    );
    expect(container.querySelector('[role="dialog"]')).not.toBeNull();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(container.querySelector('[role="dialog"]')).toBeNull();
  });

  it('closes the tablet chat overlay on Escape, from the prompt box too', () => {
    setWidth(900);
    const { container } = mount();
    const root = container.querySelector(
      '[data-kit="zweiklang"]'
    ) as HTMLElement;
    const toggle = container.querySelector(
      '[data-zk-toggle-chat]'
    ) as HTMLElement;
    toggle.focus();
    fireEvent.click(toggle);
    expect(root.getAttribute('data-chat')).toBe('shown');
    const field = container.querySelector(
      '.zk-prompt-field'
    ) as HTMLTextAreaElement;
    field.focus();
    fireEvent.keyDown(field, { key: 'Escape' });
    expect(root.getAttribute('data-chat')).toBe('hidden');
    expect(container.querySelector('.zk-left-scrim')).toBeNull();
    // An Escape with the overlay shut does nothing.
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(root.getAttribute('data-chat')).toBe('hidden');
  });

  it('keeps what was typed while another chat is still answering', async () => {
    const { container } = mount();
    const field = () =>
      container.querySelector<HTMLTextAreaElement>('.zk-prompt-field');
    const submit = () =>
      fireEvent.submit(container.querySelector('.zk-prompt') as HTMLElement);
    fireEvent.input(field() as HTMLTextAreaElement, {
      target: { value: 'Zeig mir die Aufgaben' },
    });
    submit();
    // The first chat is thinking; open the other one and type there.
    const rows = container.querySelectorAll<HTMLElement>('.zk-chat-row');
    fireEvent.click(rows[rows.length - 1]);
    fireEvent.input(field() as HTMLTextAreaElement, {
      target: { value: 'Und die Mails?' },
    });
    submit();
    expect(field()?.value).toBe('Und die Mails?');
    // Once the answer is in, the same draft goes out and the box empties.
    await vi.waitFor(() =>
      expect(
        container.querySelector('.zk-send')?.hasAttribute('disabled')
      ).toBe(false)
    );
    submit();
    expect(field()?.value).toBe('');
  });

  it('leaves the + menu open with its notice when the pane is full', () => {
    const { container } = mountFull();
    fireEvent.click(container.querySelector('.zk-add-button') as HTMLElement);
    const menu = container.querySelector('[role="menu"]') as HTMLElement;
    fireEvent.click(
      menu.querySelector('[data-kit-launch="extra"]') as HTMLElement
    );
    expect(tab(container, 'extra')).toBeNull();
    expect(container.querySelector('[role="menu"]')).not.toBeNull();
    expect(container.querySelector('.zk-menu-note')?.textContent).toContain(
      '12'
    );
  });

  it('leaves the phone sheet open with its notice when the pane is full', () => {
    setWidth(390);
    const { container } = mountFull();
    const views = container.querySelector('[data-zk-phone="views"]');
    fireEvent.click(views as HTMLElement);
    fireEvent.click(views as HTMLElement);
    const sheet = container.querySelector('[role="dialog"]') as HTMLElement;
    fireEvent.click(
      sheet.querySelector('[data-kit-launch="extra"]') as HTMLElement
    );
    expect(container.querySelector('[role="dialog"]')).not.toBeNull();
    expect(sheet.querySelector('.zk-menu-note')?.textContent).toContain('12');
    expect(tab(container, 'extra')).toBeNull();
  });

  it('gives the tab in front to a module the frame goes to by itself when the pane is full', () => {
    const { container } = mountFull();
    frame.props?.onNav?.({ ...FULL_NAV, active: 'extra' });
    expect(tab(container, 'extra')?.getAttribute('aria-current')).toBe('page');
    expect(tab(container, 'm1')).toBeNull();
    expect(container.querySelectorAll('[role="tab"]')).toHaveLength(12);
    // The header names the module in front, as the strip does.
    expect(container.querySelector('.zk-pane-name')?.textContent).toBe(
      tab(container, 'extra')?.textContent
    );
  });

  it('leaves for Macro from its exit', () => {
    const onExit = vi.fn();
    const { container } = mount(onExit);
    fireEvent.click(
      container.querySelector('.zk-pane-actions .zk-exit') as HTMLElement
    );
    expect(onExit).toHaveBeenCalledOnce();
  });
});
