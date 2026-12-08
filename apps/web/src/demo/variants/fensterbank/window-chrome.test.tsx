/**
 * Fensterbank's title bar and its snap layouts flyout: the buttons, and the
 * flyout's way to the page (a DOM event on the frame element, which the page
 * turns into a `snap` window op).
 */
import { cleanup, fireEvent, render } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FloatChromeProps } from '../kit/float/float-chrome';
import {
  PREVIEW_EVENT,
  readPreviewRequest,
  readSnapRequest,
  SNAP_EVENT,
} from './page-link';
import Chrome, { FLYOUT_PRESS_MS, FLYOUT_REST_MS } from './window-chrome';

let owner: HTMLDivElement;

/** A pointer event with the `pointerType` jsdom's plain Event would lose. */
function pointer(element: Element, type: string, pointerType: string) {
  const event = new Event(type, { bubbles: type !== 'pointerenter' });
  Object.defineProperty(event, 'pointerType', { value: pointerType });
  fireEvent(element, event);
}

function mount(extra: Partial<FloatChromeProps> = {}) {
  const props: FloatChromeProps = {
    title: 'Mail',
    state: 'normal',
    active: true,
    canClose: true,
    onMinimize: vi.fn(),
    onToggleMaximize: vi.fn(),
    onClose: vi.fn(),
    onTitlePointerDown: vi.fn(),
    ...extra,
  };
  const view = render(() => (
    <div data-split-pane="pane-7">
      <Chrome {...props} />
    </div>
  ));
  const q = (selector: string) =>
    view.container.querySelector<HTMLElement>(selector);
  return { props, q };
}

beforeEach(() => {
  vi.useFakeTimers();
  // The window the bar draws in has the page's frame element, as in the app.
  owner = document.createElement('div');
  document.body.append(owner);
  Object.defineProperty(window, 'frameElement', {
    value: owner,
    configurable: true,
  });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  Reflect.deleteProperty(window, 'frameElement');
  owner.remove();
});

describe('Fensterbank title bar', () => {
  it('shows the title and three buttons at the right: minimize, maximize, close', () => {
    const { q } = mount();
    expect(q('.fb-title-text')?.textContent).toBe('Mail');
    const buttons = [
      ...document.querySelectorAll(
        '.fb-title > button, .fb-title .fb-maximize > button'
      ),
    ];
    expect(buttons).toHaveLength(3);
  });

  it('minimizes, maximizes and closes from its buttons', () => {
    const { props, q } = mount();
    const buttons = document.querySelectorAll<HTMLElement>('.fb-title-button');
    fireEvent.click(buttons[0]);
    fireEvent.click(q('[data-fb-maximize]') as HTMLElement);
    fireEvent.click(buttons[2]);
    expect(props.onMinimize).toHaveBeenCalledOnce();
    expect(props.onToggleMaximize).toHaveBeenCalledOnce();
    expect(props.onClose).toHaveBeenCalledOnce();
  });

  it('keeps Macro last pane from closing', () => {
    mount({ canClose: false });
    const close = [
      ...document.querySelectorAll<HTMLButtonElement>('.fb-title-button'),
    ].pop();
    expect(close?.disabled).toBe(true);
  });

  it('drops Maximize where the windows fill the desk anyway', () => {
    const { q } = mount({ canMaximize: false });
    expect(q('[data-fb-maximize]')).toBeNull();
    expect(document.querySelectorAll('.fb-title-button')).toHaveLength(2);
  });

  it('maximizes on a double click of the bar, not of a button', () => {
    const { props, q } = mount();
    fireEvent.dblClick(q('.fb-title-text') as HTMLElement);
    expect(props.onToggleMaximize).toHaveBeenCalledOnce();
    fireEvent.dblClick(q('[data-fb-maximize]') as HTMLElement);
    expect(props.onToggleMaximize).toHaveBeenCalledOnce();
  });

  it('starts a drag from the bar, never from a button', () => {
    const { props, q } = mount();
    fireEvent.pointerDown(q('.fb-title-text') as HTMLElement);
    expect(props.onTitlePointerDown).toHaveBeenCalledOnce();
    fireEvent.pointerDown(q('[data-fb-maximize]') as HTMLElement);
    expect(props.onTitlePointerDown).toHaveBeenCalledOnce();
  });
});

describe('snap layouts flyout', () => {
  const heard = () => {
    const snaps = vi.fn();
    const previews = vi.fn();
    owner.addEventListener(SNAP_EVENT, snaps);
    owner.addEventListener(PREVIEW_EVENT, previews);
    return { snaps, previews };
  };

  it('opens after the pointer rests on Maximize, not at once', () => {
    const { q } = mount();
    const wrapper = q('.fb-maximize') as HTMLElement;
    pointer(wrapper, 'pointerenter', 'mouse');
    vi.advanceTimersByTime(FLYOUT_REST_MS - 1);
    expect(q('.fb-flyout')).toBeNull();
    vi.advanceTimersByTime(1);
    expect(q('.fb-flyout')).not.toBeNull();
    expect(q('[data-fb-maximize]')?.getAttribute('aria-expanded')).toBe('true');
  });

  it('draws four layouts of cells, each a snap zone', () => {
    const { q } = mount();
    pointer(q('.fb-maximize') as HTMLElement, 'pointerenter', 'mouse');
    vi.advanceTimersByTime(FLYOUT_REST_MS);
    expect(document.querySelectorAll('.fb-layout')).toHaveLength(4);
    const zones = [...document.querySelectorAll('[data-fb-zone]')].map((cell) =>
      cell.getAttribute('data-fb-zone')
    );
    expect(zones).toEqual([
      'max',
      'left',
      'right',
      'left',
      'tr',
      'br',
      'tl',
      'tr',
      'bl',
      'br',
    ]);
  });

  it('asks the page to snap this window into the pressed cell, and closes', () => {
    const { snaps } = heard();
    const { q } = mount();
    pointer(q('.fb-maximize') as HTMLElement, 'pointerenter', 'mouse');
    vi.advanceTimersByTime(FLYOUT_REST_MS);
    fireEvent.click(q('[data-fb-zone="tl"]') as HTMLElement);
    expect(snaps).toHaveBeenCalledOnce();
    expect(readSnapRequest(snaps.mock.calls[0][0])).toEqual({
      pane: 'pane-7',
      zone: 'tl',
    });
    expect(q('.fb-flyout')).toBeNull();
  });

  it('previews the zone while a cell is hovered and takes it away after', () => {
    const { previews } = heard();
    const { q } = mount();
    pointer(q('.fb-maximize') as HTMLElement, 'pointerenter', 'mouse');
    vi.advanceTimersByTime(FLYOUT_REST_MS);
    const cell = q('[data-fb-zone="right"]') as HTMLElement;
    pointer(cell, 'pointerenter', 'mouse');
    pointer(cell, 'pointerleave', 'mouse');
    const zones = previews.mock.calls.map((call) =>
      readPreviewRequest(call[0])
    );
    expect(zones).toEqual(['right', undefined]);
  });

  it('closes when the pointer leaves for good, and clears the preview', () => {
    const { previews } = heard();
    const { q } = mount();
    const wrapper = q('.fb-maximize') as HTMLElement;
    pointer(wrapper, 'pointerenter', 'mouse');
    vi.advanceTimersByTime(FLYOUT_REST_MS);
    pointer(wrapper, 'pointerleave', 'mouse');
    vi.advanceTimersByTime(300);
    expect(q('.fb-flyout')).toBeNull();
    expect(previews).toHaveBeenCalled();
  });

  it('never opens from a pointer that only passes over', () => {
    const { q } = mount();
    const wrapper = q('.fb-maximize') as HTMLElement;
    pointer(wrapper, 'pointerenter', 'mouse');
    vi.advanceTimersByTime(FLYOUT_REST_MS - 100);
    pointer(wrapper, 'pointerleave', 'mouse');
    vi.advanceTimersByTime(1000);
    expect(q('.fb-flyout')).toBeNull();
  });

  it('opens from the keyboard with ArrowDown, walks the cells and snaps on Enter', () => {
    const { snaps } = heard();
    const { q } = mount();
    const button = q('[data-fb-maximize]') as HTMLElement;
    fireEvent.keyDown(button, { key: 'ArrowDown' });
    const flyout = q('.fb-flyout') as HTMLElement;
    expect(flyout).not.toBeNull();
    expect(document.activeElement?.getAttribute('data-fb-zone')).toBe('max');
    fireEvent.keyDown(flyout, { key: 'ArrowRight' });
    expect(document.activeElement?.getAttribute('data-fb-zone')).toBe('left');
    fireEvent.keyDown(flyout, { key: 'ArrowLeft' });
    fireEvent.keyDown(flyout, { key: 'ArrowLeft' });
    // Wraps to the last cell.
    expect(document.activeElement?.getAttribute('data-fb-zone')).toBe('br');
    fireEvent.click(document.activeElement as HTMLElement);
    expect(readSnapRequest(snaps.mock.calls[0][0])?.zone).toBe('br');
  });

  it('closes on Escape and gives the button its focus back', () => {
    const { q } = mount();
    const button = q('[data-fb-maximize]') as HTMLElement;
    fireEvent.keyDown(button, { key: 'ArrowDown' });
    fireEvent.keyDown(q('.fb-flyout') as HTMLElement, { key: 'Escape' });
    expect(q('.fb-flyout')).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it('opens on a long press on touch and keeps that press from maximizing', () => {
    const { props, q } = mount();
    const button = q('[data-fb-maximize]') as HTMLElement;
    pointer(button, 'pointerdown', 'touch');
    vi.advanceTimersByTime(FLYOUT_PRESS_MS);
    expect(q('.fb-flyout')).not.toBeNull();
    pointer(button, 'pointerup', 'touch');
    fireEvent.click(button);
    expect(props.onToggleMaximize).not.toHaveBeenCalled();
    // The next tap maximizes as usual.
    fireEvent.click(button);
    expect(props.onToggleMaximize).toHaveBeenCalledOnce();
  });

  it('keeps a short tap on touch a plain maximize', () => {
    const { props, q } = mount();
    const button = q('[data-fb-maximize]') as HTMLElement;
    pointer(button, 'pointerdown', 'touch');
    vi.advanceTimersByTime(FLYOUT_PRESS_MS - 100);
    pointer(button, 'pointerup', 'touch');
    fireEvent.click(button);
    expect(q('.fb-flyout')).toBeNull();
    expect(props.onToggleMaximize).toHaveBeenCalledOnce();
  });

  it('marks the maximized window in the pictures and restores on a press', () => {
    const { props, q } = mount({ state: 'max' });
    expect(q('[data-fb-maximize]')?.getAttribute('aria-label')).toBeTruthy();
    fireEvent.keyDown(q('[data-fb-maximize]') as HTMLElement, {
      key: 'ArrowDown',
    });
    expect(q('[data-fb-zone="max"]')?.hasAttribute('data-current')).toBe(true);
    fireEvent.click(q('[data-fb-maximize]') as HTMLElement);
    expect(props.onToggleMaximize).toHaveBeenCalledOnce();
  });
});
