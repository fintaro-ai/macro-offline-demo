import { describe, expect, it } from 'vitest';
import { calloutLeftMs, calloutReadMs } from './callout-timing';
import {
  type Box,
  calloutPlacement,
  cutoutBox,
  FOCUS_RING,
  focusCutout,
  focusMark,
  overlapArea,
  oversized,
  visiblePart,
} from './geometry';

const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };

const BUTTON: Box = { left: 600, top: 300, width: 96, height: 32 };
/** A pane: the whole task list, an editor, a board column. */
const PANE: Box = { left: 280, top: 80, width: 900, height: 760 };

function inside(box: Box, viewport: { width: number; height: number }) {
  return (
    box.left >= 0 &&
    box.top >= 0 &&
    box.left + box.width <= viewport.width &&
    box.top + box.height <= viewport.height
  );
}

describe('the part of a box in the window', () => {
  it('cuts what lies outside and is undefined for what lies all outside', () => {
    expect(
      visiblePart({ left: -20, top: 850, width: 100, height: 100 }, DESKTOP)
    ).toEqual({ left: 0, top: 850, width: 80, height: 50 });
    expect(
      visiblePart({ left: 0, top: 1000, width: 100, height: 40 }, DESKTOP)
    ).toBeUndefined();
  });
});

describe('oversized', () => {
  it('lets controls, fields and list rows be framed', () => {
    expect(oversized(BUTTON, DESKTOP)).toBe(false);
    // A full-width list row is thin: it still says which row.
    expect(
      oversized({ left: 280, top: 200, width: 1100, height: 40 }, DESKTOP)
    ).toBe(false);
    // A phone's full-width field and composer.
    expect(
      oversized({ left: 16, top: 700, width: 358, height: 96 }, PHONE)
    ).toBe(false);
  });

  it('finds panes, columns, editors and dialogs too large', () => {
    expect(oversized(PANE, DESKTOP)).toBe(true);
    // A board column: narrow but most of the window's height.
    expect(
      oversized({ left: 300, top: 120, width: 280, height: 700 }, DESKTOP)
    ).toBe(true);
    // A dialog of a fair size.
    expect(
      oversized({ left: 420, top: 200, width: 600, height: 420 }, DESKTOP)
    ).toBe(true);
    // Nearly the whole width of a phone, nearly half its height.
    expect(
      oversized({ left: 0, top: 60, width: 390, height: 400 }, PHONE)
    ).toBe(true);
  });

  it('counts only the part in the window', () => {
    // A long document scrolled so that a strip of it shows.
    expect(
      oversized({ left: 280, top: 860, width: 600, height: 3000 }, DESKTOP)
    ).toBe(false);
  });
});

describe('focusMark', () => {
  it('marks a small target as it is', () => {
    expect(focusMark(BUTTON, DESKTOP, { x: 10, y: 10 })).toEqual({
      ...BUTTON,
      ring: false,
    });
  });

  it('puts a small ring at the cursor resting on a large target', () => {
    const mark = focusMark(PANE, DESKTOP, { x: 500, y: 400 });
    expect(mark).toEqual({
      left: 500 - FOCUS_RING / 2,
      top: 400 - FOCUS_RING / 2,
      width: FOCUS_RING,
      height: FOCUS_RING,
      ring: true,
    });
  });

  it('puts the ring at the middle of what shows while the cursor is elsewhere', () => {
    const mark = focusMark(PANE, DESKTOP, { x: 40, y: 40 });
    expect(mark?.ring).toBe(true);
    expect(mark && mark.left + mark.width / 2).toBe(280 + 900 / 2);
    expect(mark && mark.top + mark.height / 2).toBe(80 + 760 / 2);
  });

  it('marks nothing for a target outside the window', () => {
    expect(
      focusMark({ left: 0, top: 950, width: 200, height: 40 }, DESKTOP)
    ).toBeUndefined();
  });

  it('never marks more than a share of the window', () => {
    for (const target of [BUTTON, PANE, { ...PANE, height: 3000 }]) {
      const mark = focusMark(target, DESKTOP, { x: 600, y: 500 });
      expect(mark).toBeDefined();
      if (!mark) continue;
      expect(oversized(mark, DESKTOP)).toBe(false);
    }
  });
});

describe('focusCutout', () => {
  it('frames a small target with rounded corners', () => {
    expect(focusCutout(BUTTON, DESKTOP)).toEqual({
      ...cutoutBox(BUTTON, DESKTOP),
      ring: false,
    });
  });

  it('draws a circle for a large target', () => {
    const cutout = focusCutout(PANE, DESKTOP, { x: 500, y: 400 });
    expect(cutout?.ring).toBe(true);
    expect(cutout?.width).toBe(cutout?.height);
    expect(cutout?.radius).toBe((cutout?.width ?? 0) / 2);
    expect(cutout && cutout.width).toBeLessThan(64);
  });
});

describe('calloutPlacement', () => {
  const CALLOUT = { width: 220, height: 36 };

  it('goes below the target by default, lined up with its leading edge', () => {
    const cutout = cutoutBox(BUTTON, DESKTOP);
    const place = calloutPlacement(cutout, CALLOUT, DESKTOP, []);
    expect(place?.side).toBe('below');
    expect(place?.left).toBe(cutout.left);
    expect(place?.top).toBeGreaterThan(cutout.top + cutout.height);
  });

  it('never covers the target, wherever the target is', () => {
    const targets: Box[] = [
      BUTTON,
      { left: 1300, top: 860, width: 120, height: 32 },
      { left: 4, top: 4, width: 32, height: 32 },
      { left: 1400, top: 10, width: 32, height: 32 },
      { left: 20, top: 400, width: 1400, height: 40 },
    ];
    for (const target of targets) {
      const cutout = cutoutBox(target, DESKTOP);
      const place = calloutPlacement(cutout, CALLOUT, DESKTOP, []);
      expect(place, JSON.stringify(target)).toBeDefined();
      if (!place) continue;
      const box = { left: place.left, top: place.top, ...CALLOUT };
      expect(overlapArea(box, cutout)).toBe(0);
      expect(inside(box, DESKTOP)).toBe(true);
    }
  });

  it('goes above a target at the bottom of the window', () => {
    const cutout = cutoutBox(
      { left: 600, top: 850, width: 96, height: 32 },
      DESKTOP
    );
    expect(calloutPlacement(cutout, CALLOUT, DESKTOP, [])?.side).toBe('above');
  });

  it('slides along the edge to stay in a phone window', () => {
    const cutout = cutoutBox(
      { left: 300, top: 200, width: 80, height: 32 },
      PHONE
    );
    const place = calloutPlacement(cutout, CALLOUT, PHONE, []);
    expect(place?.side).toBe('below');
    expect((place?.left ?? 0) + CALLOUT.width).toBeLessThanOrEqual(
      PHONE.width - 8
    );
  });

  it('takes another side when below would cover the cursor or the verb', () => {
    const cutout = cutoutBox(BUTTON, DESKTOP);
    const below = {
      left: cutout.left,
      top: cutout.top + cutout.height + 10,
      ...CALLOUT,
    };
    const place = calloutPlacement(cutout, CALLOUT, DESKTOP, [below]);
    expect(place?.side).not.toBe('below');
  });

  it('never lies on the caption bar, the controls or the phone dock', () => {
    // A row low in a phone window: below it lie the caption bar and the dock.
    const cutout = cutoutBox(
      { left: 16, top: 560, width: 300, height: 40 },
      PHONE
    );
    const caption = { left: 20, top: 610, width: 350, height: 44 };
    const dock = { left: 0, top: 712, width: PHONE.width, height: 132 };
    const free = calloutPlacement(cutout, CALLOUT, PHONE, []);
    expect(free?.side).toBe('below');

    const place = calloutPlacement(cutout, CALLOUT, PHONE, [], [caption, dock]);
    expect(place?.side).toBe('above');
    if (!place) return;
    const box = { left: place.left, top: place.top, ...CALLOUT };
    expect(overlapArea(box, caption)).toBe(0);
    expect(overlapArea(box, dock)).toBe(0);
    expect(overlapArea(box, cutout)).toBe(0);
  });

  it('stays away rather than lie on the caption bar', () => {
    const cutout = cutoutBox(BUTTON, DESKTOP);
    const everywhere = { left: 0, top: 0, ...DESKTOP };
    const around = [
      { ...everywhere, height: cutout.top },
      { ...everywhere, top: cutout.top + cutout.height },
      { ...everywhere, width: cutout.left },
      { ...everywhere, left: cutout.left + cutout.width },
    ];
    expect(
      calloutPlacement(cutout, CALLOUT, DESKTOP, [], around)
    ).toBeUndefined();
  });

  it('stays away when no side has room rather than covering the target', () => {
    const cutout = cutoutBox(
      { left: 0, top: 0, width: 390, height: 844 },
      PHONE
    );
    expect(calloutPlacement(cutout, CALLOUT, PHONE, [])).toBeUndefined();
  });
});

describe('callout reading time', () => {
  it('grows with the words and has a ceiling', () => {
    const short = calloutReadMs('Open the best hit');
    const long = calloutReadMs(
      'Reply in the thread to keep the channel tidy for everyone else'
    );
    expect(short).toBeGreaterThan(0);
    expect(long).toBeGreaterThan(short);
    expect(calloutReadMs('word '.repeat(80))).toBeLessThanOrEqual(2200);
    expect(calloutReadMs('  ')).toBe(0);
  });

  it('counts the time it has been on screen, faster at a higher speed', () => {
    const text = 'Copy the link to share this demo';
    const full = calloutReadMs(text);
    expect(calloutLeftMs(text, 0, 1)).toBe(full);
    expect(calloutLeftMs(text, 400, 1)).toBe(full - 400);
    expect(calloutLeftMs(text, 400, 2)).toBe(full - 800);
    expect(calloutLeftMs(text, 400, 0.5)).toBe(full - 200);
    expect(calloutLeftMs(text, 10_000, 1)).toBe(0);
  });
});
