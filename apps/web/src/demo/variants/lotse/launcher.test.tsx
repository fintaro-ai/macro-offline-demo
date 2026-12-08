/**
 * Lotse's launcher gestures: a click opens, Shift-click and a middle click
 * open a new window, a 120 ms rest preloads (and leaving first does not),
 * the entry in front is the current page, and the commands call through.
 */
import { cleanup, fireEvent, render } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TODAY_VIEW_ID } from './catalog';
import { Launcher, type LauncherProps, PRELOAD_REST_MS } from './launcher';

function props(patch: Partial<LauncherProps> = {}): LauncherProps {
  return {
    groups: [
      { id: 'start', ids: ['home'] },
      { id: 'communication', ids: ['mail'] },
      { id: 'planning', ids: ['tasks'] },
      { id: 'native', ids: [TODAY_VIEW_ID] },
    ],
    active: 'mail',
    nav: undefined,
    marks: {},
    phone: false,
    brandName: 'Lotse',
    onOpen: vi.fn(),
    onPreload: vi.fn(),
    onSearch: vi.fn(),
    onCreate: vi.fn(),
    panelOpen: true,
    onTogglePanel: vi.fn(),
    onExit: vi.fn(),
    ...patch,
  };
}

const entry = (container: HTMLElement, id: string) =>
  container.querySelector<HTMLElement>(
    `[data-kit-launch="${id}"]`
  ) as HTMLElement;

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('Lotse launcher', () => {
  it('marks every entry and its kind, and numbers them', () => {
    const { container } = render(() => <Launcher {...props()} />);
    expect(entry(container, 'mail').dataset.kind).toBe('macro');
    expect(entry(container, TODAY_VIEW_ID).dataset.kind).toBe('native');
    expect(entry(container, 'home').getAttribute('aria-keyshortcuts')).toBe(
      'Alt+1'
    );
    expect(
      entry(container, TODAY_VIEW_ID).getAttribute('aria-keyshortcuts')
    ).toBe('Alt+4');
  });

  it('shows the entry in front as the current page', () => {
    const { container } = render(() => <Launcher {...props()} />);
    expect(entry(container, 'mail').getAttribute('aria-current')).toBe('page');
    expect(entry(container, 'tasks').getAttribute('aria-current')).toBeNull();
  });

  it('opens on a click, and in a new window on Shift or a middle click', () => {
    const onOpen = vi.fn();
    const { container } = render(() => <Launcher {...props({ onOpen })} />);
    fireEvent.click(entry(container, 'tasks'));
    fireEvent.click(entry(container, 'tasks'), { shiftKey: true });
    fireEvent(
      entry(container, 'tasks'),
      new MouseEvent('auxclick', { button: 1, bubbles: true, cancelable: true })
    );
    fireEvent(
      entry(container, 'tasks'),
      new MouseEvent('auxclick', { button: 2, bubbles: true, cancelable: true })
    );
    expect(onOpen.mock.calls).toEqual([
      ['tasks', false],
      ['tasks', true],
      ['tasks', true],
    ]);
  });

  it('preloads after a rest of 120 ms, not when the pointer leaves first', () => {
    const onPreload = vi.fn();
    const { container } = render(() => <Launcher {...props({ onPreload })} />);
    expect(PRELOAD_REST_MS).toBe(120);
    fireEvent.pointerEnter(entry(container, 'tasks'));
    vi.advanceTimersByTime(PRELOAD_REST_MS - 1);
    fireEvent.pointerLeave(entry(container, 'tasks'));
    vi.advanceTimersByTime(500);
    expect(onPreload).not.toHaveBeenCalled();

    fireEvent.pointerEnter(entry(container, 'mail'));
    vi.advanceTimersByTime(PRELOAD_REST_MS);
    expect(onPreload).toHaveBeenCalledExactlyOnceWith('mail');
  });

  it('shows an unread count from the frame', () => {
    const { container } = render(() => (
      <Launcher
        {...props({
          nav: {
            type: 'macro:demo-variant-nav',
            items: [],
            active: 'mail',
            unread: { mail: { count: 5 } },
          } as unknown as LauncherProps['nav'],
        })}
      />
    ));
    expect(
      entry(container, 'mail').querySelector('.lo-count')?.textContent
    ).toBe('5');
  });

  it('calls search, new, the pilot switch and the exit', () => {
    const p = props();
    const { container } = render(() => <Launcher {...p} />);
    const buttons = Array.from(
      container.querySelectorAll<HTMLElement>('.lo-command')
    );
    for (const button of buttons) fireEvent.click(button);
    expect(p.onSearch).toHaveBeenCalledOnce();
    expect(p.onCreate).toHaveBeenCalledOnce();
    expect(p.onTogglePanel).toHaveBeenCalledOnce();
    expect(p.onExit).toHaveBeenCalledOnce();
    const toggle = container.querySelector('[data-kit-pilot-toggle]');
    expect(toggle?.getAttribute('aria-pressed')).toBe('true');
  });

  it('keeps the pilot switch and the exit on a phone bar', () => {
    const p = props({ phone: true });
    const { container } = render(() => <Launcher {...p} />);
    expect(container.querySelector('.lo-brand')).toBeNull();
    fireEvent.click(
      container.querySelector('[data-kit-pilot-toggle]') as HTMLElement
    );
    expect(p.onTogglePanel).toHaveBeenCalledOnce();
    expect(container.querySelector('.lo-exit')).not.toBeNull();
  });
});
