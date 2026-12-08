/**
 * The launcher entry's gestures and attributes: the contract `kit-check.ts`
 * and the keyboard rely on, driven with real pointer events.
 */
import { cleanup, fireEvent, render } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  LaunchButton,
  type LaunchButtonProps,
  PRELOAD_REST_MS,
} from './launcher';

function mount(extra: Partial<LaunchButtonProps> = {}) {
  const onOpen = vi.fn();
  const onPreload = vi.fn();
  const view = render(() => (
    <LaunchButton
      id="mail"
      look="row"
      number={2}
      current={false}
      onOpen={onOpen}
      onPreload={onPreload}
      {...extra}
    />
  ));
  const button = view.container.querySelector<HTMLElement>(
    '[data-kit-launch="mail"]'
  ) as HTMLElement;
  return { button, onOpen, onPreload };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('LaunchButton', () => {
  it('carries the attributes the kit check reads, and Macro name and icon', () => {
    const { button } = mount();
    expect(button.getAttribute('data-kit-launch')).toBe('mail');
    expect(button.getAttribute('data-kind')).toBe('macro');
    expect(button.getAttribute('aria-keyshortcuts')).toBe('Alt+2');
    expect(button.querySelector('.fb-entry-label')?.textContent).not.toBe('');
    expect(button.querySelector('svg')).not.toBeNull();
  });

  it('opens on a click, and in a new window on Shift-click', () => {
    const { button, onOpen } = mount();
    fireEvent.click(button);
    fireEvent.click(button, { shiftKey: true });
    expect(onOpen).toHaveBeenNthCalledWith(1, 'mail', false);
    expect(onOpen).toHaveBeenNthCalledWith(2, 'mail', true);
  });

  it('opens a new window on a middle click only', () => {
    const { button, onOpen } = mount();
    fireEvent(button, new MouseEvent('auxclick', { button: 2, bubbles: true }));
    expect(onOpen).not.toHaveBeenCalled();
    fireEvent(button, new MouseEvent('auxclick', { button: 1, bubbles: true }));
    expect(onOpen).toHaveBeenCalledWith('mail', true);
  });

  it('preloads after the pointer rests, not before, not after it left', () => {
    const { button, onPreload } = mount();
    fireEvent.pointerEnter(button);
    vi.advanceTimersByTime(PRELOAD_REST_MS - 1);
    expect(onPreload).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onPreload).toHaveBeenCalledWith('mail');

    onPreload.mockClear();
    fireEvent.pointerEnter(button);
    vi.advanceTimersByTime(PRELOAD_REST_MS - 20);
    fireEvent.pointerLeave(button);
    vi.advanceTimersByTime(PRELOAD_REST_MS);
    expect(onPreload).not.toHaveBeenCalled();
  });

  it('marks the entry in front and the windows its module has open', () => {
    const { button } = mount({
      current: true,
      mark: { state: 'front', count: 2, panes: ['a', 'b'] },
      count: 5,
    });
    expect(button.getAttribute('aria-current')).toBe('page');
    expect(button.getAttribute('data-mark')).toBe('front');
    expect(button.getAttribute('data-count')).toBe('2');
    expect(button.querySelector('.fb-count')?.textContent).toBe('5');
  });

  it('names a taskbar icon, which shows no label, and only that look', () => {
    const pinned = mount({ look: 'pinned' });
    expect(pinned.button.getAttribute('title')).toBeTruthy();
    cleanup();
    const row = mount({ look: 'row' });
    expect(row.button.getAttribute('title')).toBeNull();
  });

  it('gives no shortcut past Alt+9', () => {
    const { button } = mount({ number: 0 });
    expect(button.getAttribute('aria-keyshortcuts')).toBeNull();
  });
});
