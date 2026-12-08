/**
 * Fensterbank's shell over a stand-in live frame that records what the page
 * posts and lets the test answer with the frame's reports: the taskbar and
 * its window buttons, the start menu, the tray, the window switcher, the
 * window keys, the snap requests of the title bars and the phone bar.
 */
import { cleanup, fireEvent, render, within } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  VARIANT_COMMAND,
  VARIANT_NAV,
  VARIANT_VIEW,
  VARIANT_WINDOW,
  VARIANT_WINDOWS,
  type VariantNavMessage,
  type VariantWindowInfo,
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
// Macro's own look: no brand kit applied.
vi.mock('../../studio/engine/store', () => ({
  useBrandStudio: () => ({
    fonts: () => [],
    activeKit: () => ({ id: 'macro', status: 'original' }),
  }),
}));

const { FensterbankShell } = await import('./shell');
const { SNAP_EVENT, PREVIEW_EVENT } = await import('./page-link');

const NAV: VariantNavMessage = {
  type: VARIANT_NAV,
  items: [
    { id: 'home', href: '/home' },
    { id: 'mail', href: '/mail' },
    { id: 'tasks', href: '/tasks' },
    { id: 'calendar', href: '/calendar' },
  ],
  active: 'home',
  unread: { mail: { has: true, count: 3 } },
};

function win(pane: string, extra: Partial<VariantWindowInfo> = {}) {
  return {
    pane,
    viewId: pane,
    title: pane,
    href: `/${pane}`,
    rect: { left: 0, top: 0, width: 0.5, height: 0.5 },
    state: 'normal',
    snap: 'none',
    active: false,
    z: 0,
    ...extra,
  } satisfies VariantWindowInfo;
}

let seq = 0;
function report(windows: VariantWindowInfo[], desktop = false) {
  seq += 1;
  frame.props?.onWindows?.({
    type: VARIANT_WINDOWS,
    windows,
    overview: false,
    desktop,
    seq,
  });
}

function mount(onExit = () => undefined) {
  const view = render(() => (
    <FensterbankShell
      variant="fensterbank"
      kit="fensterbank"
      layout="windows"
      onExit={onExit}
    />
  ));
  frame.props?.onNav?.(NAV);
  return view;
}

const q = (container: HTMLElement, selector: string) =>
  container.querySelector<HTMLElement>(selector);
const entry = (container: HTMLElement, id: string) =>
  q(container, `.fb-pinned [data-kit-launch="${id}"]`);
const ops = () =>
  frame.posted.filter((message) => message.type === VARIANT_WINDOW);
const key = (init: KeyboardEventInit) =>
  window.dispatchEvent(
    new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init })
  );

beforeEach(() => {
  frame.posted = [];
  frame.props = undefined;
  seq = 0;
  localStorage.clear();
  Object.defineProperty(window, 'innerWidth', {
    value: 1440,
    configurable: true,
  });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('Fensterbank desktop', () => {
  it('draws its root, the taskbar, the pinned modules and the clock', () => {
    const { container } = mount();
    const root = q(container, '[data-kit="fensterbank"]');
    expect(root?.getAttribute('data-demo-variant')).toBe('fensterbank');
    expect(root?.getAttribute('data-kit-layout')).toBe('windows');
    expect(root?.hasAttribute('data-demo-trigger-hidden')).toBe(true);
    expect(q(container, '.fb-taskbar')).not.toBeNull();
    expect(q(container, '[data-fb-start]')).not.toBeNull();
    expect(q(container, '.fb-clock')).not.toBeNull();
    expect(q(container, '[data-fb-show-desktop]')).not.toBeNull();
    // Pinned modules the frame lists, in pinned order; unlisted ones skipped.
    const pinned = [
      ...container.querySelectorAll('.fb-pinned [data-kit-launch]'),
    ].map((each) => each.getAttribute('data-kit-launch'));
    expect(pinned).toEqual(['home', 'mail', 'calendar', 'tasks']);
  });

  it('shows the frame as a float desk with the desktop tiles while no window shows', () => {
    const { container } = mount();
    expect(frame.props?.float).toBe(true);
    expect(frame.props?.phone).toBe(false);
    // Before the frame reports its windows the tiles wait.
    expect(q(container, '.fb-tiles-layer')?.hasAttribute('data-away')).toBe(
      true
    );
    report([]);
    expect(q(container, '.fb-tiles-layer')?.hasAttribute('data-away')).toBe(
      false
    );
    expect(q(container, '[data-fb-shortcut="mail"]')).not.toBeNull();
    report([win('mail', { active: true })]);
    expect(q(container, '.fb-tiles-layer')?.hasAttribute('data-away')).toBe(
      true
    );
    report([win('mail', { active: true, state: 'min' })]);
    expect(q(container, '.fb-tiles-layer')?.hasAttribute('data-away')).toBe(
      false
    );
  });

  it('opens a shortcut tile on a double click and on Enter', () => {
    const { container } = mount();
    report([]);
    const tile = q(container, '[data-fb-shortcut="tasks"]') as HTMLElement;
    fireEvent.click(tile, { detail: 1 });
    expect(ops()).toHaveLength(0);
    // A keyboard activation (no click count) opens at once.
    fireEvent.click(tile, { detail: 0 });
    expect(ops()).toHaveLength(1);
    frame.posted = [];
    fireEvent.dblClick(tile);
    expect(ops()).toContainEqual(
      expect.objectContaining({ op: 'open', viewId: 'tasks', newWindow: false })
    );
  });

  it('opens a pressed module as a window, a new one with Shift', () => {
    const { container } = mount();
    fireEvent.click(entry(container, 'tasks') as HTMLElement);
    fireEvent.click(entry(container, 'tasks') as HTMLElement, {
      shiftKey: true,
    });
    expect(ops()).toContainEqual(
      expect.objectContaining({ op: 'open', viewId: 'tasks', newWindow: false })
    );
    expect(ops()).toContainEqual(
      expect.objectContaining({ op: 'open', viewId: 'tasks', newWindow: true })
    );
  });

  it('raises a module with a window behind, and takes the one in front home', () => {
    const { container } = mount();
    report([win('tasks'), win('mail', { active: true, z: 1 })]);
    fireEvent.click(entry(container, 'tasks') as HTMLElement);
    expect(ops()).toContainEqual(
      expect.objectContaining({ op: 'open', viewId: 'tasks' })
    );
    fireEvent.click(entry(container, 'mail') as HTMLElement);
    expect(frame.posted).toContainEqual(
      expect.objectContaining({ type: VARIANT_VIEW, viewId: 'mail' })
    );
  });

  it('opens an entry by its Alt number', () => {
    mount();
    key({ code: 'Digit2', key: '2', altKey: true });
    expect(ops()).toContainEqual(
      expect.objectContaining({ op: 'open', viewId: 'mail' })
    );
  });

  it('shows the unread of a module on its entry and the total in the tray', () => {
    const { container } = mount();
    expect(
      entry(container, 'mail')?.querySelector('.fb-count')?.textContent
    ).toBe('3');
    expect(q(container, '.fb-badge')?.textContent).toBe('3');
  });

  it('leaves for Macro from the start menu', () => {
    const onExit = vi.fn();
    const { container } = mount(onExit);
    fireEvent.click(q(container, '[data-fb-start]') as HTMLElement);
    fireEvent.click(q(container, '.fb-exit') as HTMLElement);
    expect(onExit).toHaveBeenCalledOnce();
  });
});

describe('Fensterbank taskbar windows', () => {
  it('draws one button per window, the front one marked', () => {
    const { container } = mount();
    report([win('mail', { z: 0 }), win('tasks', { active: true, z: 1 })]);
    const tasks = [...container.querySelectorAll('[data-fb-task]')];
    expect(tasks.map((task) => task.getAttribute('data-fb-task'))).toEqual([
      'mail',
      'tasks',
    ]);
    expect(tasks.map((task) => task.getAttribute('data-state'))).toEqual([
      'open',
      'front',
    ]);
    expect(tasks[1].getAttribute('aria-pressed')).toBe('true');
  });

  it('keeps each button in its place while the windows are raised', () => {
    const { container } = mount();
    report([win('mail', { z: 0 }), win('tasks', { active: true, z: 1 })]);
    report([win('mail', { active: true, z: 2 }), win('tasks', { z: 1 })]);
    const tasks = [...container.querySelectorAll('[data-fb-task]')];
    expect(tasks.map((task) => task.getAttribute('data-fb-task'))).toEqual([
      'mail',
      'tasks',
    ]);
  });

  it('minimizes the front window, raises one behind, restores a minimized one', () => {
    const { container } = mount();
    report([
      win('mail', { z: 0 }),
      win('tasks', { active: true, z: 1 }),
      win('calendar', { state: 'min', z: 2 }),
    ]);
    fireEvent.click(q(container, '[data-fb-task="tasks"]') as HTMLElement);
    fireEvent.click(q(container, '[data-fb-task="mail"]') as HTMLElement);
    fireEvent.click(q(container, '[data-fb-task="calendar"]') as HTMLElement);
    expect(ops()).toEqual([
      expect.objectContaining({ op: 'minimize', pane: 'tasks' }),
      expect.objectContaining({ op: 'focus', pane: 'mail' }),
      expect.objectContaining({ op: 'restore', pane: 'calendar' }),
    ]);
  });

  it('puts every window away and back from the show-desktop strip', () => {
    const { container } = mount();
    report([win('mail', { active: true })]);
    const strip = q(container, '[data-fb-show-desktop]') as HTMLElement;
    fireEvent.click(strip);
    expect(ops().at(-1)).toEqual(
      expect.objectContaining({ op: 'desktop', on: true })
    );
    report([win('mail', { active: true })], true);
    expect(strip.getAttribute('aria-pressed')).toBe('true');
    expect(q(container, '.fb-tiles-layer')?.hasAttribute('data-away')).toBe(
      false
    );
    fireEvent.click(strip);
    expect(ops().at(-1)).toEqual(
      expect.objectContaining({ op: 'desktop', on: false })
    );
  });
});

describe('Fensterbank start menu', () => {
  const openStart = (container: HTMLElement) => {
    fireEvent.click(q(container, '[data-fb-start]') as HTMLElement);
    return q(container, '#fb-start-menu') as HTMLElement;
  };

  it('opens from the start button and Alt+S, closes on Escape', () => {
    const { container } = mount();
    openStart(container);
    expect(q(container, '#fb-start-menu')).not.toBeNull();
    key({ key: 'Escape', code: 'Escape' });
    expect(q(container, '#fb-start-menu')).toBeNull();
    key({ code: 'KeyS', key: 's', altKey: true });
    expect(q(container, '#fb-start-menu')).not.toBeNull();
    key({ code: 'KeyS', key: 's', altKey: true });
    expect(q(container, '#fb-start-menu')).toBeNull();
  });

  it('lists the modules in Macro groups with names and icons, pinned and recent', () => {
    const { container } = mount();
    fireEvent.click(entry(container, 'tasks') as HTMLElement);
    const menu = openStart(container);
    expect(within(menu).getAllByRole('heading').length).toBeGreaterThan(2);
    expect(menu.querySelectorAll('.fb-tiles [data-kit-launch]')).toHaveLength(
      4
    );
    expect(
      menu.querySelectorAll('[data-kit-launch="tasks"]').length
    ).toBeGreaterThanOrEqual(3);
    for (const launch of menu.querySelectorAll('[data-kit-launch]')) {
      expect(launch.getAttribute('data-kind')).toBe('macro');
      expect(launch.querySelector('svg')).not.toBeNull();
    }
  });

  it('opens a module from its row and closes', () => {
    const { container } = mount();
    const menu = openStart(container);
    fireEvent.click(
      menu.querySelector('.fb-row [data-kit-launch="calendar"]') as HTMLElement
    );
    expect(ops()).toContainEqual(
      expect.objectContaining({ op: 'open', viewId: 'calendar' })
    );
    expect(q(container, '#fb-start-menu')).toBeNull();
  });

  it('narrows to matches while typing and opens the first on Enter', () => {
    const { container } = mount();
    const menu = openStart(container);
    const field = menu.querySelector('input') as HTMLInputElement;
    fireEvent.input(field, { target: { value: 'task' } });
    expect(menu.querySelectorAll('.fb-row')).toHaveLength(1);
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(ops()).toContainEqual(
      expect.objectContaining({ op: 'open', viewId: 'tasks' })
    );
  });

  it('hands the search to Macro when nothing matches, and from its own row', () => {
    const { container } = mount();
    const menu = openStart(container);
    const field = menu.querySelector('input') as HTMLInputElement;
    fireEvent.input(field, { target: { value: 'zzzz' } });
    expect(menu.querySelector('.fb-empty')).not.toBeNull();
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(frame.posted).toContainEqual({
      type: VARIANT_COMMAND,
      command: 'search',
    });
    expect(q(container, '#fb-start-menu')).toBeNull();
  });

  it("starts Macro's New menu from the foot", () => {
    const { container } = mount();
    openStart(container);
    fireEvent.click(q(container, '[data-fb-create]') as HTMLElement);
    expect(frame.posted).toContainEqual({
      type: VARIANT_COMMAND,
      command: 'create',
    });
  });

  it('pins and unpins a module on the taskbar, and keeps that', () => {
    const { container } = mount();
    const menu = openStart(container);
    const pin = (id: string) =>
      menu
        .querySelector(`.fb-row [data-kit-launch="${id}"]`)
        ?.closest('.fb-row')
        ?.querySelector<HTMLElement>('.fb-pin') as HTMLElement;
    fireEvent.click(pin('tasks'));
    expect(entry(container, 'tasks')).toBeNull();
    expect(
      JSON.parse(
        localStorage.getItem('macro-demo:world:variant-fensterbank') ?? '{}'
      ).pinned
    ).not.toContain('tasks');
    fireEvent.click(pin('tasks'));
    expect(entry(container, 'tasks')).not.toBeNull();
  });

  it('closes on a press outside it, not on one inside', () => {
    const { container } = mount();
    const menu = openStart(container);
    fireEvent.pointerDown(menu.querySelector('input') as HTMLElement);
    expect(q(container, '#fb-start-menu')).not.toBeNull();
    fireEvent.pointerDown(q(container, '.fb-main') as HTMLElement);
    expect(q(container, '#fb-start-menu')).toBeNull();
  });
});

describe('Fensterbank tray', () => {
  it('opens the quick settings and sets the colour mode', () => {
    const { container } = mount();
    const root = q(container, '[data-kit="fensterbank"]') as HTMLElement;
    fireEvent.click(q(container, '[data-fb-tray="quick"]') as HTMLElement);
    fireEvent.click(q(container, '[data-fb-theme="dark"]') as HTMLElement);
    expect(root.getAttribute('data-theme')).toBe('dark');
    fireEvent.click(q(container, '[data-fb-theme="light"]') as HTMLElement);
    expect(root.getAttribute('data-theme')).toBe('light');
    expect(
      JSON.parse(
        localStorage.getItem('macro-demo:world:variant-fensterbank') ?? '{}'
      ).theme
    ).toBe('light');
  });

  it('shows the language as following Macro, not as a choice', () => {
    const { container } = mount();
    fireEvent.click(q(container, '[data-fb-tray="quick"]') as HTMLElement);
    expect(q(container, '[data-fb-language]')?.textContent).toBeTruthy();
    expect(
      container.querySelectorAll('.fb-quick select, .fb-quick [data-fb-lang]')
    ).toHaveLength(0);
  });

  it('opens all windows from the quick settings', () => {
    const { container } = mount();
    fireEvent.click(q(container, '[data-fb-tray="quick"]') as HTMLElement);
    fireEvent.click(q(container, '[data-fb-overview]') as HTMLElement);
    expect(ops().at(-1)).toEqual(
      expect.objectContaining({ op: 'overview', on: true })
    );
  });

  it('lists what is unread and opens the module from it', () => {
    const { container } = mount();
    fireEvent.click(q(container, '[data-fb-tray="notify"]') as HTMLElement);
    fireEvent.click(q(container, '[data-fb-notify="mail"]') as HTMLElement);
    expect(ops()).toContainEqual(
      expect.objectContaining({ op: 'open', viewId: 'mail' })
    );
    expect(q(container, '.fb-notify')).toBeNull();
  });

  it('shows one flyout at a time', () => {
    const { container } = mount();
    fireEvent.click(q(container, '[data-fb-tray="quick"]') as HTMLElement);
    fireEvent.click(q(container, '[data-fb-tray="notify"]') as HTMLElement);
    expect(q(container, '.fb-quick')).toBeNull();
    expect(q(container, '.fb-notify')).not.toBeNull();
  });

  it('puts a flyout away when focus moves into the frame', () => {
    const { container } = mount();
    fireEvent.click(q(container, '[data-fb-tray="quick"]') as HTMLElement);
    window.dispatchEvent(new Event('blur'));
    expect(q(container, '.fb-quick')).toBeNull();
  });
});

describe('Fensterbank window keys and switcher', () => {
  const three = () =>
    report([
      win('mail', { z: 0 }),
      win('tasks', { z: 1 }),
      win('calendar', { active: true, z: 2 }),
    ]);

  it('snaps, minimizes and closes the window in front with Alt keys', () => {
    mount();
    three();
    key({ code: 'ArrowLeft', key: 'ArrowLeft', altKey: true });
    key({ code: 'KeyM', key: 'm', altKey: true });
    key({ code: 'KeyW', key: 'w', altKey: true });
    key({ code: 'KeyO', key: 'o', altKey: true });
    key({ code: 'KeyD', key: 'd', altKey: true });
    expect(ops()).toEqual([
      expect.objectContaining({ op: 'snap', pane: 'calendar', zone: 'left' }),
      expect.objectContaining({ op: 'minimize', pane: 'calendar' }),
      expect.objectContaining({ op: 'close', pane: 'calendar' }),
      expect.objectContaining({ op: 'overview', on: true }),
      expect.objectContaining({ op: 'desktop', on: true }),
    ]);
  });

  it('shows the switcher on Alt+` and focuses the window it points at when Alt is let go', () => {
    const { container } = mount();
    three();
    key({ code: 'Backquote', key: '`', altKey: true });
    const switcher = q(container, '[data-fb-switcher]');
    expect(switcher).not.toBeNull();
    const cards = [
      ...(switcher as HTMLElement).querySelectorAll('[data-fb-switcher-pane]'),
    ];
    // Most recently used first: the window in front, then the one under it.
    expect(
      cards.map((card) => card.getAttribute('data-fb-switcher-pane'))
    ).toEqual(['calendar', 'tasks', 'mail']);
    expect(cards[1].getAttribute('aria-selected')).toBe('true');
    // Nothing moves in the frame while Alt is held.
    expect(ops()).toHaveLength(0);
    window.dispatchEvent(
      new KeyboardEvent('keyup', { code: 'AltLeft', key: 'Alt' })
    );
    expect(ops()).toEqual([
      expect.objectContaining({ op: 'focus', pane: 'tasks' }),
    ]);
    expect(q(container, '[data-fb-switcher]')).toBeNull();
  });

  it('steps on with each press, backwards with Shift, and ignores a held key', () => {
    const { container } = mount();
    three();
    key({ code: 'Backquote', key: '`', altKey: true });
    key({ code: 'Backquote', key: '`', altKey: true, repeat: true });
    key({ code: 'Backquote', key: '`', altKey: true });
    const selected = () =>
      q(container, '[aria-selected="true"]')?.getAttribute(
        'data-fb-switcher-pane'
      );
    expect(selected()).toBe('mail');
    key({ code: 'Backquote', key: '~', altKey: true, shiftKey: true });
    expect(selected()).toBe('tasks');
    window.dispatchEvent(
      new KeyboardEvent('keyup', { code: 'AltRight', key: 'Alt' })
    );
    expect(ops()).toEqual([
      expect.objectContaining({ op: 'focus', pane: 'tasks' }),
    ]);
  });

  it('opens with Ctrl+Alt+Tab as well', () => {
    const { container } = mount();
    three();
    key({ code: 'Tab', key: 'Tab', altKey: true, ctrlKey: true });
    expect(q(container, '[data-fb-switcher]')).not.toBeNull();
  });

  it('cancels on Escape without moving anything, and does nothing for one window', () => {
    const { container } = mount();
    three();
    key({ code: 'Backquote', key: '`', altKey: true });
    key({ key: 'Escape', code: 'Escape' });
    expect(q(container, '[data-fb-switcher]')).toBeNull();
    window.dispatchEvent(
      new KeyboardEvent('keyup', { code: 'AltLeft', key: 'Alt' })
    );
    expect(ops()).toHaveLength(0);
    report([win('mail', { active: true })]);
    key({ code: 'Backquote', key: '`', altKey: true });
    expect(q(container, '[data-fb-switcher]')).toBeNull();
  });

  it('picks with the arrow keys and Enter, and by pressing a card', () => {
    const { container } = mount();
    three();
    key({ code: 'Backquote', key: '`', altKey: true });
    key({ key: 'ArrowRight', code: 'ArrowRight' });
    key({ key: 'Enter', code: 'Enter' });
    expect(ops()).toEqual([
      expect.objectContaining({ op: 'focus', pane: 'mail' }),
    ]);
    key({ code: 'Backquote', key: '`', altKey: true });
    fireEvent.pointerDown(
      q(container, '[data-fb-switcher-pane="mail"]') as HTMLElement
    );
    expect(ops().at(-1)).toEqual(
      expect.objectContaining({ op: 'focus', pane: 'mail' })
    );
  });

  it('commits when Alt is let go in the frame', async () => {
    const { container } = mount();
    three();
    key({ code: 'Backquote', key: '`', altKey: true });
    frame.props?.onKey?.({ key: 'cycle-end' });
    expect(ops()).toEqual([
      expect.objectContaining({ op: 'focus', pane: 'tasks' }),
    ]);
    expect(q(container, '[data-fb-switcher]')).toBeNull();
  });

  it('commits after a moment when the page lost focus mid-switch', () => {
    vi.useFakeTimers();
    const { container } = mount();
    three();
    key({ code: 'Backquote', key: '`', altKey: true });
    window.dispatchEvent(new Event('blur'));
    vi.advanceTimersByTime(1000);
    expect(ops()).toEqual([
      expect.objectContaining({ op: 'focus', pane: 'tasks' }),
    ]);
    expect(q(container, '[data-fb-switcher]')).toBeNull();
  });

  it('takes the window keys the frame passes on', () => {
    mount();
    three();
    frame.props?.onKey?.({ key: 'snap', dir: 'right' });
    frame.props?.onKey?.({ key: 'cycle', back: false });
    frame.props?.onKey?.({ key: 'tab', n: 2 });
    expect(ops()).toEqual([
      expect.objectContaining({ op: 'snap', pane: 'calendar', zone: 'right' }),
      expect.objectContaining({ op: 'open', viewId: 'mail' }),
    ]);
  });

  it('leaves the keys to a field being typed in', () => {
    mount();
    three();
    const field = document.createElement('input');
    document.body.append(field);
    field.dispatchEvent(
      new KeyboardEvent('keydown', {
        code: 'KeyM',
        key: 'm',
        altKey: true,
        bubbles: true,
      })
    );
    field.remove();
    expect(ops()).toHaveLength(0);
  });
});

describe('Fensterbank snap requests from the title bars', () => {
  it('snaps the window a title bar names and shows a preview meanwhile', () => {
    const { container } = mount();
    report([win('mail', { active: true })]);
    const host = q(container, '.fb-frame-host') as HTMLElement;
    Object.defineProperty(host, 'clientWidth', { value: 1000 });
    Object.defineProperty(host, 'clientHeight', { value: 600 });
    host.dispatchEvent(
      new CustomEvent(PREVIEW_EVENT, {
        bubbles: true,
        detail: { zone: 'left' },
      })
    );
    const preview = q(container, '[data-fb-snap-preview]');
    expect(preview).not.toBeNull();
    expect(
      Number.parseFloat((preview as HTMLElement).style.width)
    ).toBeGreaterThan(300);
    host.dispatchEvent(
      new CustomEvent(SNAP_EVENT, {
        bubbles: true,
        detail: { pane: 'mail', zone: 'left' },
      })
    );
    expect(ops()).toEqual([
      expect.objectContaining({ op: 'snap', pane: 'mail', zone: 'left' }),
    ]);
    expect(q(container, '[data-fb-snap-preview]')).toBeNull();
  });

  it('clears the preview when the pointer leaves the cell, and ignores a bad request', () => {
    const { container } = mount();
    const host = q(container, '.fb-frame-host') as HTMLElement;
    host.dispatchEvent(
      new CustomEvent(PREVIEW_EVENT, { bubbles: true, detail: { zone: 'tr' } })
    );
    expect(q(container, '[data-fb-snap-preview]')).not.toBeNull();
    host.dispatchEvent(
      new CustomEvent(PREVIEW_EVENT, { bubbles: true, detail: {} })
    );
    expect(q(container, '[data-fb-snap-preview]')).toBeNull();
    host.dispatchEvent(
      new CustomEvent(SNAP_EVENT, {
        bubbles: true,
        detail: { pane: 'x', zone: 'third' },
      })
    );
    expect(ops()).toHaveLength(0);
  });
});

describe('Fensterbank on a phone', () => {
  beforeEach(() => {
    Object.defineProperty(window, 'innerWidth', {
      value: 390,
      configurable: true,
    });
  });

  it('frames Macro in its phone layout over a bottom bar with Search and Start', () => {
    const { container } = mount();
    expect(frame.props?.phone).toBe(true);
    expect(frame.props?.float).toBe(false);
    const bar = q(container, '.fb-taskbar[data-phone]');
    expect(bar).not.toBeNull();
    expect(
      bar?.querySelectorAll('[data-kit-launch]').length
    ).toBeGreaterThanOrEqual(3);
    expect(q(container, '.fb-tray')).toBeNull();
    expect(q(container, '.fb-tiles-layer')).toBeNull();
    expect(q(container, '[data-kit-viewport="phone"]')).not.toBeNull();
  });

  it('presses a module in the frame and Search through Macro', () => {
    const { container } = mount();
    fireEvent.click(
      q(container, '.fb-taskbar [data-kit-launch="mail"]') as HTMLElement
    );
    expect(frame.posted).toContainEqual(
      expect.objectContaining({ type: VARIANT_VIEW, viewId: 'mail' })
    );
    fireEvent.click(
      q(container, '.fb-phone-button:not(.fb-start)') as HTMLElement
    );
    expect(frame.posted).toContainEqual({
      type: VARIANT_COMMAND,
      command: 'search',
    });
  });

  it('opens the start sheet with the quick settings in it', () => {
    const { container } = mount();
    fireEvent.click(q(container, '.fb-phone-button.fb-start') as HTMLElement);
    const sheet = q(container, '#fb-start-menu');
    expect(sheet?.getAttribute('data-phone')).toBe('');
    expect(sheet?.querySelector('[data-fb-theme="dark"]')).not.toBeNull();
    expect(sheet?.querySelector('[data-fb-overview]')).toBeNull();
  });
});
