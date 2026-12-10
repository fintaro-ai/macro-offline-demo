/**
 * Where the dock sits, which line a chip says, and the cursor overlay's store.
 */
import { describe, expect, it, vi } from 'vitest';
import { createOverlayStore } from './overlay';
import {
  AGENT_PALETTES,
  chipLine,
  flagSide,
  hotCornerBox,
  placeDock,
} from './presence-model';
import type { AgentState } from './session';
import { AGENT_COLORS } from './types';

const VIEWPORT = { width: 1280, height: 800 };
const DOCK = { width: 360, height: 120 };

function agent(patch: Partial<AgentState> = {}): AgentState {
  return {
    id: 'a',
    name: 'Mara',
    color: 'blue',
    role: 'writer',
    activity: 'waiting',
    edits: 0,
    ...patch,
  };
}

describe('palettes', () => {
  it('give every colour token a strong, a soft and an ink colour', () => {
    for (const color of AGENT_COLORS) {
      const palette = AGENT_PALETTES[color];
      expect(palette.solid).toMatch(/^#[0-9a-f]{6}$/);
      expect(palette.soft).toMatch(/^rgba\(/);
      expect(palette.ink).toBe('#ffffff');
    }
    const solids = AGENT_COLORS.map((color) => AGENT_PALETTES[color].solid);
    expect(new Set(solids).size).toBe(AGENT_COLORS.length);
  });
});

describe('chipLine', () => {
  it('says writing while an agent types and its own words while it works', () => {
    expect(chipLine(agent({ activity: 'writing' }), false)).toEqual({
      kind: 'writing',
    });
    expect(
      chipLine(agent({ activity: 'working', status: 'reads the brief' }), false)
    ).toEqual({ kind: 'status', status: 'reads the brief' });
    expect(chipLine(agent({ activity: 'working' }), false)).toEqual({
      kind: 'working',
    });
    expect(chipLine(agent({ activity: 'waiting' }), false)).toEqual({
      kind: 'waiting',
    });
  });

  it('says paused for every agent that is not done, and done for the rest', () => {
    expect(chipLine(agent({ activity: 'writing' }), true)).toEqual({
      kind: 'paused',
    });
    expect(chipLine(agent({ activity: 'done' }), true)).toEqual({
      kind: 'done',
    });
  });

  it('says paused for an agent the visitor holds alone, while the run plays', () => {
    expect(chipLine(agent({ activity: 'writing', held: true }), false)).toEqual(
      {
        kind: 'paused',
      }
    );
    // A held agent that is done stays done.
    expect(chipLine(agent({ activity: 'done', held: true }), false)).toEqual({
      kind: 'done',
    });
  });
});

describe('placeDock', () => {
  const base = {
    viewport: VIEWPORT,
    size: DOCK,
    touch: false,
    bottomChrome: 0,
    topInset: 0,
  };

  it('takes the bottom centre when nothing is in the way', () => {
    const placement = placeDock({ ...base, obstacles: [] });
    expect(placement.anchor).toBe('bottom-center');
    expect(placement.box.left).toBe((1280 - 360) / 2);
    expect(placement.box.top + placement.box.height).toBeLessThan(800);
  });

  it('keeps clear of the Demo button, the call window and the writing place', () => {
    const calls = { left: 800, top: 520, width: 440, height: 260 };
    const caret = { left: 600, top: 700, width: 2, height: 20 };
    const placement = placeDock({
      ...base,
      obstacles: [calls, caret, hotCornerBox(VIEWPORT, 56)],
    });
    expect(placement.anchor).not.toBe('bottom-center');
    for (const obstacle of [calls, caret]) {
      const clear =
        placement.box.left >= obstacle.left + obstacle.width ||
        placement.box.left + placement.box.width <= obstacle.left ||
        placement.box.top >= obstacle.top + obstacle.height ||
        placement.box.top + placement.box.height <= obstacle.top;
      expect(clear).toBe(true);
    }
  });

  it('goes to the bottom left before it covers the header at the top', () => {
    // Writing near the bottom centre: the dock leaves the centre, but not for the title bar.
    const caret = { left: 600, top: 700, width: 2, height: 20 };
    const placement = placeDock({ ...base, obstacles: [caret] });
    expect(placement.anchor).toBe('bottom-left');
  });

  it('stays where it is while nothing covers it', () => {
    const placement = placeDock({
      ...base,
      current: 'top-center',
      obstacles: [{ left: 0, top: 700, width: 1280, height: 100 }],
    });
    expect(placement.anchor).toBe('top-center');
  });

  it('moves when something covers it, and takes the least covered anchor when all are', () => {
    const everywhere = [{ left: 0, top: 0, width: 1280, height: 800 }];
    const placement = placeDock({
      ...base,
      current: 'top-center',
      obstacles: everywhere,
    });
    // Every anchor is covered by the same area; the first one tried is kept.
    expect(placement.anchor).toBe('bottom-center');

    const topBar = [{ left: 0, top: 0, width: 1280, height: 200 }];
    expect(
      placeDock({ ...base, current: 'top-center', obstacles: topBar }).anchor
    ).toBe('bottom-center');
  });

  it('keeps above the phone dock and below the top safe area on a phone', () => {
    const phone = { width: 390, height: 844 };
    const size = { width: 366, height: 110 };
    const above = placeDock({
      viewport: phone,
      size,
      obstacles: [{ left: 0, top: 0, width: 390, height: 40 }],
      touch: true,
      bottomChrome: 96,
      topInset: 47,
    });
    expect(above.anchor).toBe('bottom-center');
    expect(above.box.top + above.box.height).toBeLessThanOrEqual(844 - 96);

    // Writing near the bottom moves the dock to the top, below the safe area.
    const below = placeDock({
      viewport: phone,
      size,
      obstacles: [{ left: 0, top: 600, width: 390, height: 120 }],
      touch: true,
      bottomChrome: 96,
      topInset: 47,
    });
    expect(below.anchor).toBe('top-center');
    expect(below.box.top).toBeGreaterThanOrEqual(47);
  });
});

describe('flag side', () => {
  it('flips below a caret at the top of the window', () => {
    expect(flagSide({ left: 0, top: 10, width: 2, height: 18 })).toBe('below');
    expect(flagSide({ left: 0, top: 200, width: 2, height: 18 })).toBe('above');
  });

  it('sits behind a caret that asks for it while the window has room', () => {
    const caret = { left: 400, top: 200, width: 2, height: 18 };
    const room = { viewportWidth: 1280, name: 'Mara' };
    expect(flagSide(caret, 'after', room)).toBe('after');
    // No room behind a caret at the window's edge: above it, or below at the top.
    const edge = { ...caret, left: 1250 };
    expect(flagSide(edge, 'after', room)).toBe('above');
    expect(flagSide({ ...edge, top: 5 }, 'after', room)).toBe('below');
    // Without the request nothing changes.
    expect(flagSide(caret, 'above', room)).toBe('above');
  });
});

describe('the overlay store', () => {
  const anchor = { kind: 'caret' as const, rects: () => [] };

  it('lists placed anchors in order and drops hidden ones', () => {
    const store = createOverlayStore();
    const listener = vi.fn();
    store.subscribe(listener);
    store.overlay.place('a', anchor);
    store.overlay.place('b', anchor);
    expect(store.list().map((each) => each.agentId)).toEqual(['a', 'b']);
    store.overlay.place('a', undefined);
    expect(store.list().map((each) => each.agentId)).toEqual(['b']);
    expect(listener).toHaveBeenCalledTimes(3);
  });

  it('says nothing when hiding an agent that is not shown, and clears all at once', () => {
    const store = createOverlayStore();
    const listener = vi.fn();
    store.subscribe(listener);
    store.overlay.place('ghost', undefined);
    store.clear();
    expect(listener).not.toHaveBeenCalled();
    store.overlay.place('a', anchor);
    store.clear();
    expect(store.list()).toEqual([]);
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
