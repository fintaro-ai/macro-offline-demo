/**
 * Zweiklang's launcher gestures and menu: click, Shift click, middle click,
 * the 120 ms preload rest, the data attributes the checks read, and keys.
 */
import { cleanup, fireEvent, render } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { moduleGroups } from '../kit/launcher';
import { NATIVE_VIEWS, TODAY_VIEW } from './catalog';
import {
  AddMenu,
  createEntryGestures,
  PRELOAD_REST_MS,
  ViewsList,
} from './launcher';
import { defaultTabs } from './tabs';

const GROUPS = moduleGroups(
  [
    { id: 'home', href: '/home' },
    { id: 'mail', href: '/mail' },
    { id: 'tasks', href: '/tasks' },
  ],
  NATIVE_VIEWS.map((view) => view.id)
);

function menu(opens = true) {
  const onOpen = vi.fn(() => opens);
  const onPreload = vi.fn();
  const view = render(() => (
    <AddMenu
      groups={GROUPS}
      tabs={defaultTabs()}
      active="mail"
      nav={undefined}
      onOpen={onOpen}
      onPreload={onPreload}
    />
  ));
  return { ...view, onOpen, onPreload };
}

const toggle = (container: HTMLElement) =>
  container.querySelector<HTMLElement>('.zk-add-button') as HTMLElement;
const item = (container: HTMLElement, id: string) =>
  container.querySelector<HTMLElement>(`[data-kit-launch="${id}"]`);

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('entry gestures', () => {
  function Probe(props: {
    onOpen: (id: string, background: boolean) => void;
    onPreload: (id: string) => void;
    onMiddle?: (id: string) => void;
  }) {
    const gestures = createEntryGestures(() => 'mail', props);
    return (
      <button type="button" data-testid="probe" {...gestures}>
        probe
      </button>
    );
  }

  it('opens on click and in the background on Shift click', () => {
    const onOpen = vi.fn();
    const { getByTestId } = render(() => (
      <Probe onOpen={onOpen} onPreload={() => undefined} />
    ));
    fireEvent.click(getByTestId('probe'));
    fireEvent.click(getByTestId('probe'), { shiftKey: true });
    expect(onOpen.mock.calls).toEqual([
      ['mail', false],
      ['mail', true],
    ]);
  });

  it('opens in the background on a middle click, or hands it to onMiddle', () => {
    const onOpen = vi.fn();
    const onMiddle = vi.fn();
    const first = render(() => (
      <Probe onOpen={onOpen} onPreload={() => undefined} />
    ));
    fireEvent(
      first.getByTestId('probe'),
      new MouseEvent('auxclick', { button: 1, bubbles: true, cancelable: true })
    );
    expect(onOpen).toHaveBeenCalledWith('mail', true);
    cleanup();
    const second = render(() => (
      <Probe onOpen={onOpen} onPreload={() => undefined} onMiddle={onMiddle} />
    ));
    fireEvent(
      second.getByTestId('probe'),
      new MouseEvent('auxclick', { button: 1, bubbles: true, cancelable: true })
    );
    expect(onMiddle).toHaveBeenCalledWith('mail');
    // Another button does nothing.
    fireEvent(
      second.getByTestId('probe'),
      new MouseEvent('auxclick', { button: 2, bubbles: true })
    );
    expect(onMiddle).toHaveBeenCalledOnce();
  });

  it('preloads once the pointer has rested, not on a pass-through', () => {
    const onPreload = vi.fn();
    const { getByTestId } = render(() => (
      <Probe onOpen={() => undefined} onPreload={onPreload} />
    ));
    const probe = getByTestId('probe');
    fireEvent.pointerEnter(probe);
    vi.advanceTimersByTime(PRELOAD_REST_MS - 1);
    fireEvent.pointerLeave(probe);
    vi.advanceTimersByTime(PRELOAD_REST_MS);
    expect(onPreload).not.toHaveBeenCalled();
    fireEvent.pointerEnter(probe);
    vi.advanceTimersByTime(PRELOAD_REST_MS);
    expect(onPreload).toHaveBeenCalledWith('mail');
    expect(PRELOAD_REST_MS).toBe(120);
  });
});

describe('add menu', () => {
  it('stays closed until opened, then lists every module and own view', () => {
    const { container } = menu();
    expect(container.querySelector('[role="menu"]')).toBeNull();
    fireEvent.click(toggle(container));
    expect(toggle(container).getAttribute('aria-expanded')).toBe('true');
    for (const id of [
      'home',
      'mail',
      'tasks',
      ...NATIVE_VIEWS.map((v) => v.id),
    ])
      expect(item(container, id)).not.toBeNull();
  });

  it('marks entries with their kind and the one in front', () => {
    const { container } = menu();
    fireEvent.click(toggle(container));
    expect(item(container, 'mail')?.dataset.kind).toBe('macro');
    expect(item(container, TODAY_VIEW)?.dataset.kind).toBe('native');
    expect(item(container, 'mail')?.getAttribute('aria-current')).toBe('page');
    expect(item(container, 'tasks')?.getAttribute('aria-current')).toBeNull();
  });

  it('opens an entry and closes; Shift keeps the menu open', () => {
    const { container, onOpen } = menu();
    fireEvent.click(toggle(container));
    fireEvent.click(item(container, 'home') as HTMLElement, { shiftKey: true });
    expect(onOpen).toHaveBeenLastCalledWith('home', true);
    expect(container.querySelector('[role="menu"]')).not.toBeNull();
    fireEvent.click(item(container, 'home') as HTMLElement);
    expect(onOpen).toHaveBeenLastCalledWith('home', false);
    expect(container.querySelector('[role="menu"]')).toBeNull();
  });

  it('stays open when the entry did not open (the pane is full)', () => {
    const { container, onOpen } = menu(false);
    fireEvent.click(toggle(container));
    fireEvent.click(item(container, 'home') as HTMLElement);
    expect(onOpen).toHaveBeenLastCalledWith('home', false);
    expect(container.querySelector('[role="menu"]')).not.toBeNull();
  });

  it('closes on Escape and moves with the arrow keys', () => {
    const { container } = menu();
    fireEvent.click(toggle(container));
    const root = container.querySelector('[role="menu"]') as HTMLElement;
    const items = [...root.querySelectorAll<HTMLElement>('[role="menuitem"]')];
    items[0].focus();
    fireEvent.keyDown(root, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(items[1]);
    fireEvent.keyDown(root, { key: 'End' });
    expect(document.activeElement).toBe(items.at(-1));
    fireEvent.keyDown(root, { key: 'Escape' });
    expect(container.querySelector('[role="menu"]')).toBeNull();
  });

  it('closes on a press outside', () => {
    const { container } = menu();
    fireEvent.click(toggle(container));
    fireEvent.pointerDown(document.body);
    expect(container.querySelector('[role="menu"]')).toBeNull();
  });
});

describe('views list', () => {
  it('says why a view did not open', () => {
    const { getByRole } = render(() => (
      <ViewsList
        groups={GROUPS}
        tabs={defaultTabs()}
        active="mail"
        nav={undefined}
        notice="Full"
        onOpen={() => true}
        onPreload={() => undefined}
      />
    ));
    expect(getByRole('status').textContent).toBe('Full');
  });
});
