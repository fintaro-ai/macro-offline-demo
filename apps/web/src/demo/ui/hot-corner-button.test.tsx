/**
 * The hot corner over the real button and timing: the Demo button is in the
 * page only while a mouse is in the zone, on the button, or the keyboard has
 * it; a click does what Alt+Shift+D does on the plain page. The page's size,
 * the pointer and the navigation are stood in.
 */
import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  touch: false,
  open: vi.fn(),
  hiddenPage: false,
}));

vi.mock('@core/mobile/isTouchDevice', () => ({
  isTouchDevice: () => state.touch,
}));
vi.mock('./launcher-hotkey', () => ({ openDemoToolsPage: state.open }));
// Events a test dispatches are never trusted, which opens at once.
vi.mock('./launcher', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  launcherPressOf: (event: MouseEvent) => ({
    trusted: true,
    keyboard: event.detail === 0,
    automated: false,
  }),
}));

import {
  HOT_CORNER_FADE_MS,
  HOT_CORNER_HIDE_MS,
  HOT_CORNER_SIZE,
} from './hot-corner';
import DemoHotCorner from './hot-corner-button';
import { LAUNCHER_DWELL_MS, LAUNCHER_WAKE_MS } from './launcher';

const WIDTH = 1440;
const HEIGHT = 900;

function pointer(
  type: string,
  x: number,
  y: number,
  init: { pointerType?: string; buttons?: number } = {}
) {
  const event = new MouseEvent(type, {
    clientX: x,
    clientY: y,
    buttons: init.buttons ?? 0,
    bubbles: true,
  });
  Object.defineProperty(event, 'pointerType', {
    value: init.pointerType ?? 'mouse',
  });
  return event;
}

function move(x: number, y: number, init?: { pointerType?: string }) {
  document.dispatchEvent(pointer('pointermove', x, y, init));
}

function enterCorner() {
  move(WIDTH - 10, HEIGHT - 10);
}

function leaveCorner() {
  move(WIDTH / 2, HEIGHT / 2);
}

function button(): HTMLElement | null {
  return document.querySelector('[data-demo-hot-corner] button');
}

function wrapper(): HTMLElement | null {
  return document.querySelector('[data-demo-hot-corner]');
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('innerWidth', WIDTH);
  vi.stubGlobal('innerHeight', HEIGHT);
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: false }))
  );
  state.touch = false;
  state.hiddenPage = false;
  document.body.innerHTML = '';
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  document.body.innerHTML = '';
});

describe('the hot corner button', () => {
  it('is not in the page until the mouse enters the zone', () => {
    render(() => <DemoHotCorner />);
    expect(button()).toBeNull();
    leaveCorner();
    move(WIDTH - HOT_CORNER_SIZE - 1, HEIGHT - 10);
    expect(button()).toBeNull();
  });

  it('shows the launcher button, named like the shell names it', () => {
    render(() => <DemoHotCorner />);
    enterCorner();
    const shown = screen.getByRole('button', {
      name: 'Open the demo controls',
    });
    expect(shown).toBe(button());
    expect(shown.getAttribute('aria-haspopup')).toBe('dialog');
    expect(wrapper()?.hasAttribute('data-leaving')).toBe(false);
  });

  it('fades out 1.5 s after the mouse left, then leaves the page', () => {
    render(() => <DemoHotCorner />);
    enterCorner();
    leaveCorner();
    vi.advanceTimersByTime(HOT_CORNER_HIDE_MS - 1);
    expect(wrapper()?.hasAttribute('data-leaving')).toBe(false);
    vi.advanceTimersByTime(1);
    expect(wrapper()?.hasAttribute('data-leaving')).toBe(true);
    vi.advanceTimersByTime(HOT_CORNER_FADE_MS);
    expect(button()).toBeNull();
  });

  it('leaves at once after the wait with reduced motion', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: true }))
    );
    render(() => <DemoHotCorner />);
    enterCorner();
    leaveCorner();
    vi.advanceTimersByTime(HOT_CORNER_HIDE_MS);
    expect(button()).toBeNull();
  });

  it('stays while the mouse is on the button, outside the zone', () => {
    render(() => <DemoHotCorner />);
    enterCorner();
    const shown = button();
    if (!shown) throw new Error('no button');
    fireEvent.pointerEnter(shown);
    leaveCorner();
    vi.advanceTimersByTime(HOT_CORNER_HIDE_MS * 3);
    expect(button()).not.toBeNull();
    fireEvent.pointerLeave(shown);
    vi.advanceTimersByTime(HOT_CORNER_HIDE_MS + HOT_CORNER_FADE_MS);
    expect(button()).toBeNull();
  });

  it('comes back when the mouse returns while it fades', () => {
    render(() => <DemoHotCorner />);
    enterCorner();
    leaveCorner();
    vi.advanceTimersByTime(HOT_CORNER_HIDE_MS + 10);
    expect(wrapper()?.hasAttribute('data-leaving')).toBe(true);
    enterCorner();
    expect(wrapper()?.hasAttribute('data-leaving')).toBe(false);
    vi.advanceTimersByTime(HOT_CORNER_HIDE_MS * 3);
    expect(button()).not.toBeNull();
  });

  it('ignores touch and pen pointers', () => {
    render(() => <DemoHotCorner />);
    move(WIDTH - 10, HEIGHT - 10, { pointerType: 'touch' });
    move(WIDTH - 10, HEIGHT - 10, { pointerType: 'pen' });
    expect(button()).toBeNull();
  });

  it('does not show while a mouse button is held (a drag through the corner)', () => {
    render(() => <DemoHotCorner />);
    document.dispatchEvent(
      pointer('pointermove', WIDTH - 10, HEIGHT - 10, { buttons: 1 })
    );
    expect(button()).toBeNull();
  });

  it('hides after the pointer leaves the window from the corner', () => {
    render(() => <DemoHotCorner />);
    enterCorner();
    document.documentElement.dispatchEvent(
      pointer('pointerleave', WIDTH - 1, HEIGHT - 1)
    );
    vi.advanceTimersByTime(HOT_CORNER_HIDE_MS + HOT_CORNER_FADE_MS);
    expect(button()).toBeNull();
  });

  it('adds no element until it shows, and stops listening when unmounted', () => {
    const view = render(() => <DemoHotCorner />);
    expect(wrapper()).toBeNull();
    expect(view.container.innerHTML).toBe('');
    view.unmount();
    enterCorner();
    expect(wrapper()).toBeNull();
  });

  it('does not show where a page takes the corner for its own chrome', () => {
    const own = document.createElement('div');
    own.setAttribute('data-demo-trigger-hidden', '');
    document.body.append(own);
    render(() => <DemoHotCorner />);
    enterCorner();
    expect(button()).toBeNull();
    // The zone stays held, so leaving and entering again tries again.
    leaveCorner();
    own.remove();
    enterCorner();
    expect(button()).not.toBeNull();
  });
});

describe('what a click does', () => {
  it('opens the demo tools page like Alt+Shift+D, once the mouse rested on it', () => {
    render(() => <DemoHotCorner />);
    enterCorner();
    const shown = button();
    if (!shown) throw new Error('no button');
    fireEvent.pointerEnter(shown);
    vi.advanceTimersByTime(LAUNCHER_DWELL_MS);
    fireEvent.click(shown, { detail: 1 });
    expect(state.open).toHaveBeenCalledTimes(1);
  });

  it('only wakes on a quick first click, which keeps it, and opens on the next', () => {
    render(() => <DemoHotCorner />);
    enterCorner();
    const shown = button();
    if (!shown) throw new Error('no button');
    fireEvent.pointerEnter(shown);
    fireEvent.click(shown, { detail: 1 });
    expect(state.open).not.toHaveBeenCalled();
    leaveCorner();
    fireEvent.pointerLeave(shown);
    vi.advanceTimersByTime(HOT_CORNER_HIDE_MS * 1.5);
    expect(button()).not.toBeNull();
    fireEvent.click(shown, { detail: 1 });
    expect(state.open).toHaveBeenCalledTimes(1);
  });

  it('lets the awake button go when the second press never comes', () => {
    render(() => <DemoHotCorner />);
    enterCorner();
    const shown = button();
    if (!shown) throw new Error('no button');
    fireEvent.pointerEnter(shown);
    fireEvent.click(shown, { detail: 1 });
    leaveCorner();
    fireEvent.pointerLeave(shown);
    vi.advanceTimersByTime(
      LAUNCHER_WAKE_MS + HOT_CORNER_HIDE_MS + HOT_CORNER_FADE_MS
    );
    expect(button()).toBeNull();
  });

  it('opens at once from the keyboard', () => {
    render(() => <DemoHotCorner />);
    enterCorner();
    const shown = button();
    if (!shown) throw new Error('no button');
    fireEvent.click(shown, { detail: 0 });
    expect(state.open).toHaveBeenCalledTimes(1);
  });
});

describe('the keyboard', () => {
  it('keeps the button while it has the focus and lets it go on blur', () => {
    render(() => <DemoHotCorner />);
    enterCorner();
    const shown = button();
    if (!shown) throw new Error('no button');
    expect(shown.tabIndex).toBeGreaterThanOrEqual(0);
    shown.focus();
    expect(document.activeElement).toBe(shown);
    leaveCorner();
    vi.advanceTimersByTime(HOT_CORNER_HIDE_MS * 3);
    expect(button()).not.toBeNull();
    shown.blur();
    vi.advanceTimersByTime(HOT_CORNER_HIDE_MS + HOT_CORNER_FADE_MS);
    expect(button()).toBeNull();
  });
});

describe('the pinned button (GitHub Pages build)', () => {
  it('is in the page at rest, without the mouse in the corner', () => {
    render(() => <DemoHotCorner pinned />);
    expect(button()).not.toBeNull();
    expect(wrapper()?.hasAttribute('data-demo-hot-corner-pinned')).toBe(true);
    screen.getByRole('button', { name: 'Open the demo controls' });
  });

  it('never fades out', () => {
    render(() => <DemoHotCorner pinned />);
    enterCorner();
    leaveCorner();
    vi.advanceTimersByTime(HOT_CORNER_HIDE_MS + HOT_CORNER_FADE_MS + 1000);
    expect(button()).not.toBeNull();
    expect(wrapper()?.hasAttribute('data-leaving')).toBe(false);
  });

  it('opens the demo tools page like the hot corner does', () => {
    render(() => <DemoHotCorner pinned />);
    const shown = button();
    if (!shown) throw new Error('no button');
    fireEvent.pointerEnter(shown);
    vi.advanceTimersByTime(LAUNCHER_DWELL_MS);
    fireEvent.click(shown, { detail: 1 });
    expect(state.open).toHaveBeenCalledTimes(1);
  });

  it('gives way to a page that takes the corner', () => {
    const own = document.createElement('div');
    own.setAttribute('data-demo-trigger-hidden', '');
    document.body.append(own);
    render(() => <DemoHotCorner pinned />);
    expect(button()).toBeNull();
  });
});
