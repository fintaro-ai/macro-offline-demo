/**
 * UIX's launcher: the button each entry wears, the gestures (click,
 * Shift-click, middle click, the 120 ms preload rest), the attributes the
 * checks read, and the commands on the bar.
 */
import { cleanup, fireEvent, render } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { moduleGroups } from '../kit/launcher';
import { NATIVE_VIEWS } from './catalog';
import { entrySize, entryVariant, Launcher, PRELOAD_REST_MS } from './launcher';

const GROUPS = moduleGroups(
  [
    { id: 'home', href: '/home' },
    { id: 'mail', href: '/mail' },
    { id: 'tasks', href: '/tasks' },
  ],
  NATIVE_VIEWS.map((view) => view.id)
);

function bar(phone = false) {
  const handlers = {
    onOpen: vi.fn(),
    onPreload: vi.fn(),
    onSearch: vi.fn(),
    onCreate: vi.fn(),
    onExit: vi.fn(),
    onBrand: vi.fn(),
  };
  const view = render(() => (
    <Launcher
      groups={GROUPS}
      active="mail"
      nav={undefined}
      marks={{}}
      phone={phone}
      brandName="UIX"
      brands={[
        { id: 'macro', name: 'Macro' },
        { id: 'kira', name: 'Kira' },
      ]}
      brandId="macro"
      {...handlers}
    />
  ));
  const entry = (id: string) =>
    view.container.querySelector<HTMLElement>(
      `[data-kit-launch="${id}"]`
    ) as HTMLElement;
  return { ...view, ...handlers, entry };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('entryVariant', () => {
  it('wears the secondary button in front and the ghost button otherwise', () => {
    expect(entryVariant(true)).toBe('secondary');
    expect(entryVariant(false)).toBe('ghost');
  });
});

describe('entrySize', () => {
  it('labels only the entry in front on a desktop, none on a phone', () => {
    expect(entrySize(true, false)).toBe('sm');
    expect(entrySize(false, false)).toBe('icon-sm');
    expect(entrySize(true, true)).toBe('icon-md');
    expect(entrySize(false, true)).toBe('icon-md');
  });
});

describe('launcher', () => {
  it('names every icon-only entry by its label', () => {
    const { entry } = bar();
    expect(entry('tasks').getAttribute('aria-label')).toBe('Tasks');
    expect(entry('mail').getAttribute('aria-label')).toBeNull();
    expect(entry('mail').textContent).toContain('Email');
  });

  it('marks the entry in front and every entry for the checks', () => {
    const { entry } = bar();
    expect(entry('mail').getAttribute('aria-current')).toBe('page');
    expect(entry('home').getAttribute('aria-current')).toBeNull();
    expect(entry('mail').dataset.kind).toBe('macro');
    expect(entry('uix-today').dataset.kind).toBe('native');
  });

  it('opens on click, and as a new window on Shift-click or middle click', () => {
    const { entry, onOpen } = bar();
    fireEvent.click(entry('tasks'));
    fireEvent.click(entry('home'), { shiftKey: true });
    fireEvent(
      entry('mail'),
      new MouseEvent('auxclick', { bubbles: true, button: 1 })
    );
    expect(onOpen.mock.calls).toEqual([
      ['tasks', false],
      ['home', true],
      ['mail', true],
    ]);
  });

  it('preloads after the pointer rests, not before or after leaving', () => {
    const { entry, onPreload } = bar();
    fireEvent.pointerEnter(entry('tasks'));
    vi.advanceTimersByTime(PRELOAD_REST_MS - 1);
    expect(onPreload).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onPreload).toHaveBeenCalledWith('tasks');
    fireEvent.pointerEnter(entry('home'));
    fireEvent.pointerLeave(entry('home'));
    vi.advanceTimersByTime(PRELOAD_REST_MS);
    expect(onPreload).toHaveBeenCalledTimes(1);
  });

  it('runs Search, New and the exit from the bar', () => {
    const { getByText, onSearch, onCreate, onExit } = bar();
    fireEvent.click(getByText('Search'));
    fireEvent.click(getByText('New'));
    fireEvent.click(getByText('Back to Macro'));
    expect(onSearch).toHaveBeenCalledOnce();
    expect(onCreate).toHaveBeenCalledOnce();
    expect(onExit).toHaveBeenCalledOnce();
  });

  it('names its icon-only buttons on a phone and leaves New to Macro', () => {
    const { entry, queryByText, getByLabelText } = bar(true);
    expect(entry('tasks').getAttribute('aria-label')).toBeTruthy();
    expect(queryByText('New')).toBeNull();
    expect(getByLabelText('Search')).toBeTruthy();
  });

  // Picking a kit from the open menu is checked in a real browser
  // (README, Measured): jsdom cannot open Kobalte's menu.
  it('names the applied brand on the colour menu on a desktop', () => {
    const { getByLabelText } = bar();
    expect(getByLabelText('Colours: Macro')).toBeTruthy();
  });

  it('leaves the colour menu out of the phone bar', () => {
    const { queryByLabelText } = bar(true);
    expect(queryByLabelText('Colours: Macro')).toBeNull();
  });
});
