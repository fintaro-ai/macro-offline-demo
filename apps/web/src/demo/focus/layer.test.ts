import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { publishAgentAttention } from '../agent/runtime/attention';
import {
  FOCUS_AGENT_ATTRIBUTE,
  FOCUS_DIM_ATTRIBUTE,
  FOCUS_IDLE_ATTRIBUTE,
  FOCUS_MODE_ATTRIBUTE,
  FOCUS_ON_ATTRIBUTE,
  FOCUS_REVEALED_ATTRIBUTE,
  type FocusLayer,
  startFocusLayer,
} from './layer';

const root = document.documentElement;
let layer: FocusLayer | undefined;

/** Events a test dispatches count as the visitor's. */
const start = (mode: Parameters<typeof startFocusLayer>[0]) => {
  layer = startFocusLayer(mode, { trusted: () => true });
  return layer;
};

const byId = (id: string) => {
  const element = document.getElementById(id);
  if (!element) throw new Error(`missing #${id}`);
  return element;
};

function place(
  element: Element,
  box: { left: number; top: number; width: number; height: number }
): void {
  element.getBoundingClientRect = () =>
    ({
      ...box,
      x: box.left,
      y: box.top,
      right: box.left + box.width,
      bottom: box.top + box.height,
      toJSON: () => box,
    }) as DOMRect;
}

function press(target: Element, point = { x: 0, y: 0 }): void {
  target.dispatchEvent(
    new MouseEvent('pointerdown', {
      bubbles: true,
      clientX: point.x,
      clientY: point.y,
    })
  );
}

beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = `
    <div data-ui="sidebar-rail" id="rail"><button id="home">Home</button></div>
    <main id="page">
      <div data-split-pane="a" id="first">
        <div data-split-header id="header"><button id="title">Mail</button></div>
        <div data-view-shell-main id="list"><button id="row">Row</button></div>
      </div>
      <div data-split-pane="b" id="second"><button id="doc">Doc</button></div>
    </main>
  `;
  place(byId('rail'), { left: 0, top: 0, width: 56, height: 800 });
});

afterEach(() => {
  layer?.dispose();
  layer = undefined;
  publishAgentAttention({ active: false, target: undefined });
  vi.useRealTimers();
  document.body.innerHTML = '';
});

describe('the focus layer', () => {
  it('marks the root with its mode and leaves nothing behind for classic', () => {
    const focus = start('focus');
    expect(root.getAttribute(FOCUS_MODE_ATTRIBUTE)).toBe('focus');
    focus.setMode('classic');
    expect(root.hasAttribute(FOCUS_MODE_ATTRIBUTE)).toBe(false);
    expect(document.querySelector(`[${FOCUS_DIM_ATTRIBUTE}]`)).toBeNull();
  });

  it('cleans every mark when disposed', () => {
    start('reveal');
    layer?.dispose();
    layer = undefined;
    for (const attribute of [
      FOCUS_MODE_ATTRIBUTE,
      FOCUS_REVEALED_ATTRIBUTE,
      FOCUS_AGENT_ATTRIBUTE,
      FOCUS_IDLE_ATTRIBUTE,
    ]) {
      expect(root.hasAttribute(attribute)).toBe(false);
    }
  });
});

describe('reveal', () => {
  it('starts with every part hidden', () => {
    const reveal = start('reveal');
    expect(reveal.revealed()).toEqual([]);
    expect(root.getAttribute(FOCUS_REVEALED_ATTRIBUTE)).toBe('');
  });

  it('shows the part the agent targets, then everything once it leaves', () => {
    const reveal = start('reveal');
    publishAgentAttention({ active: true });
    expect(root.hasAttribute(FOCUS_AGENT_ATTRIBUTE)).toBe(true);
    publishAgentAttention({ target: byId('home') });
    expect(reveal.revealed()).toEqual(['rail']);
    // A button in the header of the second split shows both.
    byId('second').insertAdjacentHTML(
      'afterbegin',
      '<div data-split-header><button id="close">x</button></div>'
    );
    publishAgentAttention({ target: byId('close') });
    expect(reveal.revealed()).toEqual(['rail', 'header', 'panes']);
    expect(root.getAttribute(FOCUS_REVEALED_ATTRIBUTE)).toBe(
      'rail header panes'
    );
    publishAgentAttention({ active: false, target: undefined });
    expect(reveal.revealed()).toEqual([
      'rail',
      'sidebar',
      'header',
      'dock',
      'panes',
    ]);
    expect(root.hasAttribute(FOCUS_AGENT_ATTRIBUTE)).toBe(false);
  });

  it('shows a hidden part when a tap lands near it', () => {
    const reveal = start('reveal');
    press(byId('page'), { x: 200, y: 300 });
    expect(reveal.revealed()).toEqual([]);
    press(byId('page'), { x: 80, y: 300 });
    expect(reveal.revealed()).toEqual(['rail']);
  });

  it('shows everything on Escape', () => {
    const reveal = start('reveal');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(reveal.revealed()).toHaveLength(5);
  });

  it('shows a part the keyboard tabs into, not one focused by code', () => {
    const reveal = start('reveal');
    byId('title').focus();
    expect(reveal.revealed()).toEqual([]);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab' }));
    byId('home').focus();
    expect(reveal.revealed()).toEqual(['rail']);
  });

  it('starts over when it is chosen again', () => {
    const reveal = start('reveal');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    reveal.setMode('focus');
    reveal.setMode('reveal');
    expect(reveal.revealed()).toEqual([]);
  });
});

describe('focus and stage', () => {
  const dimmedIds = () =>
    [...document.querySelectorAll(`[${FOCUS_DIM_ATTRIBUTE}]`)].map(
      (element) => element.id
    );

  it('keeps the first split in focus before anything was chosen', () => {
    start('focus');
    vi.runOnlyPendingTimers();
    expect(dimmedIds()).toEqual(['rail', 'second']);
    expect(byId('first').hasAttribute(FOCUS_ON_ATTRIBUTE)).toBe(true);
  });

  it('follows a press, and the agent while it works', () => {
    start('stage');
    press(byId('doc'));
    vi.runOnlyPendingTimers();
    // The other split steps back as a whole.
    expect(dimmedIds()).toEqual(['rail', 'first']);

    publishAgentAttention({ active: true, target: byId('home') });
    vi.runOnlyPendingTimers();
    expect(dimmedIds()).toEqual(['first', 'second']);

    // The visitor takes over: their press wins over the agent's target.
    press(byId('row'));
    vi.runOnlyPendingTimers();
    expect(dimmedIds()).toEqual(['rail', 'second']);
  });

  it('follows the hovered region after a short rest', () => {
    start('focus');
    byId('home').dispatchEvent(
      new MouseEvent('pointermove', { bubbles: true })
    );
    vi.advanceTimersByTime(500);
    expect(dimmedIds()).not.toContain('rail');
    expect(dimmedIds()).toEqual(['first', 'second']);
  });

  it('keeps the target of the agent in focus while the pointer rests elsewhere', () => {
    start('focus');
    publishAgentAttention({ active: true, target: byId('home') });
    vi.runOnlyPendingTimers();
    expect(byId('rail').hasAttribute(FOCUS_ON_ATTRIBUTE)).toBe(true);
    byId('row').dispatchEvent(new MouseEvent('pointermove', { bubbles: true }));
    vi.advanceTimersByTime(500);
    byId('row').focus();
    vi.advanceTimersByTime(500);
    expect(byId('rail').hasAttribute(FOCUS_ON_ATTRIBUTE)).toBe(true);
    expect(byId('list').hasAttribute(FOCUS_ON_ATTRIBUTE)).toBe(false);
    expect(dimmedIds()).toEqual(['first', 'second']);

    // Once the agent is done, hover follows the pointer again.
    publishAgentAttention({ active: false, target: undefined });
    byId('doc').dispatchEvent(new MouseEvent('pointermove', { bubbles: true }));
    vi.advanceTimersByTime(500);
    expect(byId('second').hasAttribute(FOCUS_ON_ATTRIBUTE)).toBe(true);
  });
});

describe('quiet', () => {
  it('goes idle after a few seconds and wakes on movement', () => {
    start('quiet');
    expect(root.hasAttribute(FOCUS_IDLE_ATTRIBUTE)).toBe(false);
    vi.advanceTimersByTime(3600);
    expect(root.hasAttribute(FOCUS_IDLE_ATTRIBUTE)).toBe(true);
    document.dispatchEvent(new MouseEvent('pointermove'));
    expect(root.hasAttribute(FOCUS_IDLE_ATTRIBUTE)).toBe(false);
  });

  it('never goes idle while the agent works', () => {
    start('quiet');
    publishAgentAttention({ active: true });
    vi.advanceTimersByTime(10_000);
    expect(root.hasAttribute(FOCUS_IDLE_ATTRIBUTE)).toBe(false);
  });
});
