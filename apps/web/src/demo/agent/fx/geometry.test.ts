import { describe, expect, it } from 'vitest';
import {
  captionSide,
  captionZones,
  cutoutBox,
  dockSide,
  dockZones,
  fillsWindow,
  KEEP_CLEAR,
  labelPlacement,
  obstruction,
  overlapArea,
} from './geometry';

const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };

describe('cutoutBox', () => {
  it('leaves room around the element and rounds the corners', () => {
    const cutout = cutoutBox(
      { left: 300, top: 200, width: 120, height: 32 },
      DESKTOP
    );

    expect(cutout).toEqual({
      left: 294,
      top: 194,
      width: 132,
      height: 44,
      radius: 12,
    });
  });

  it('grows around the centre of a small icon button', () => {
    const cutout = cutoutBox(
      { left: 100, top: 100, width: 16, height: 16 },
      DESKTOP
    );

    expect(cutout).toEqual({
      left: 88,
      top: 88,
      width: 40,
      height: 40,
      radius: 12,
    });
  });

  it('stays inside the window for an element at its edge', () => {
    const cutout = cutoutBox(
      { left: 0, top: 780, width: 390, height: 60 },
      PHONE
    );

    expect(cutout.left).toBe(4);
    expect(cutout.top).toBe(774);
    expect(cutout.left + cutout.width).toBe(386);
    expect(cutout.top + cutout.height).toBe(840);
  });

  it('never has a radius larger than half the cut-out', () => {
    const cutout = cutoutBox(
      { left: 10, top: 838, width: 300, height: 30 },
      PHONE
    );

    expect(cutout.height).toBe(8);
    expect(cutout.radius).toBe(4);
  });
});

describe('fillsWindow', () => {
  it('is true for a pane that takes most of the window', () => {
    expect(
      fillsWindow({ left: 280, top: 0, width: 1160, height: 900 }, DESKTOP)
    ).toBe(true);
  });

  it('is false for a row and for a tall but narrow rail', () => {
    expect(
      fillsWindow({ left: 550, top: 190, width: 860, height: 48 }, DESKTOP)
    ).toBe(false);
    expect(
      fillsWindow({ left: 0, top: 0, width: 280, height: 900 }, DESKTOP)
    ).toBe(false);
  });

  it('counts only the part of the element inside the window', () => {
    expect(
      fillsWindow({ left: 0, top: 700, width: 1440, height: 2000 }, DESKTOP)
    ).toBe(false);
  });
});

describe('labelPlacement', () => {
  const label = { width: 90, height: 28 };

  it('goes above the leading edge of the cut-out when there is room', () => {
    const place = labelPlacement(
      { left: 294, top: 194, width: 132, height: 44 },
      label,
      DESKTOP,
      []
    );

    expect(place).toEqual({ side: 'above', left: 294, top: 158 });
  });

  it('goes below a cut-out at the top of the window', () => {
    const place = labelPlacement(
      { left: 1280, top: 10, width: 100, height: 44 },
      label,
      DESKTOP,
      []
    );

    expect(place).toEqual({ side: 'below', left: 1280, top: 62 });
  });

  it('slides along the edge to stay in the window', () => {
    const place = labelPlacement(
      { left: 340, top: 300, width: 44, height: 44 },
      label,
      PHONE,
      []
    );

    expect(place).toEqual({ side: 'above', left: 292, top: 264 });
  });

  it('gives way to the bubble and the name tag', () => {
    const cutout = { left: 294, top: 194, width: 132, height: 44 };
    const bubbleAbove = { left: 280, top: 60, width: 320, height: 130 };

    const place = labelPlacement(cutout, label, DESKTOP, [bubbleAbove]);

    expect(place).toEqual({ side: 'below', left: 294, top: 246 });
  });

  it('takes the place that covers least when none is free', () => {
    const cutout = { left: 100, top: 100, width: 100, height: 40 };
    const above = { left: 0, top: 0, width: 400, height: 99 };
    const below = { left: 0, top: 141, width: 400, height: 4 };
    const after = { left: 201, top: 0, width: 400, height: 400 };
    const before = { left: 0, top: 0, width: 99, height: 400 };

    const place = labelPlacement(cutout, label, DESKTOP, [
      above,
      below,
      after,
      before,
    ]);

    expect(place.side).toBe('below');
  });

  it('sits inside a cut-out that leaves no room around it', () => {
    const place = labelPlacement(
      { left: 4, top: 4, width: 382, height: 836 },
      label,
      PHONE,
      []
    );

    expect(place).toEqual({ side: 'inside', left: 12, top: 12 });
  });
});

describe('captionSide', () => {
  const zones = captionZones({ width: 720, height: 120 }, DESKTOP, {
    top: 16,
    bottom: 80,
  });

  it('places the bar in the middle of each side, inside the insets', () => {
    expect(zones.top).toEqual({ left: 360, top: 16, width: 720, height: 120 });
    expect(zones.bottom).toEqual({
      left: 360,
      top: 700,
      width: 720,
      height: 120,
    });
  });

  it('stays where it is while nothing is under it', () => {
    const row = { left: 550, top: 190, width: 860, height: 48 };

    expect(captionSide('bottom', zones, [row], false)).toBe('bottom');
    expect(captionSide('top', zones, [], false)).toBe('top');
  });

  it('changes sides when it would cover what the agent works on', () => {
    const lowButton = { left: 700, top: 760, width: 120, height: 36 };

    expect(captionSide('bottom', zones, [lowButton], false)).toBe('top');
  });

  it('stays when the other side covers as much', () => {
    const pane = { left: 280, top: 0, width: 1160, height: 900 };

    expect(captionSide('bottom', zones, [pane], false)).toBe('bottom');
    expect(captionSide('top', zones, [pane], false)).toBe('top');
  });

  it('returns to the bottom only once that side has been free for a while', () => {
    const row = { left: 550, top: 190, width: 860, height: 48 };

    expect(captionSide('top', zones, [row], false)).toBe('top');
    expect(captionSide('top', zones, [], true)).toBe('bottom');
  });
});

describe('dockSide', () => {
  const bar = { width: 340, height: 52 };
  const summary = { width: 448, height: 150 };
  const insets = { top: 8, bottom: 16 };
  const barOnly = dockZones(bar, undefined, DESKTOP, insets, 8);
  const withSummary = dockZones(bar, summary, DESKTOP, insets, 8);
  const composer = {
    box: { left: 554, top: 799, width: 859, height: 40 },
    weight: KEEP_CLEAR,
  };

  it('puts the bar at the edge and the summary between it and the page', () => {
    expect(withSummary.bottom).toEqual([
      { left: 550, top: 832, width: 340, height: 52 },
      { left: 496, top: 674, width: 448, height: 150 },
    ]);
    expect(withSummary.top).toEqual([
      { left: 550, top: 8, width: 340, height: 52 },
      { left: 496, top: 68, width: 448, height: 150 },
    ]);
    expect(barOnly.bottom).toHaveLength(1);
  });

  it('reads only the size of a measured bar', () => {
    const measured = { left: 3, top: 700, width: 340, height: 52 };

    expect(dockZones(measured, undefined, DESKTOP, insets, 8)).toEqual(barOnly);
  });

  it('docks at the bottom while nothing lies there', () => {
    const header = {
      box: { left: 1300, top: 16, width: 80, height: 32 },
      weight: KEEP_CLEAR,
    };

    expect(dockSide('bottom', barOnly, [header])).toBe('bottom');
    expect(dockSide('top', barOnly, [])).toBe('bottom');
  });

  it('takes the top when a composer lies at the bottom', () => {
    expect(dockSide('bottom', barOnly, [composer])).toBe('top');
  });

  it('takes the top when the summary would cover the last control', () => {
    const lastControl = {
      box: { left: 608, top: 729, width: 248, height: 40 },
      weight: KEEP_CLEAR,
    };

    expect(dockSide('bottom', barOnly, [lastControl])).toBe('bottom');
    expect(dockSide('bottom', withSummary, [lastControl])).toBe('top');
  });

  it('prefers covering an ordinary control to covering a composer', () => {
    const tabs = {
      box: { left: 560, top: 16, width: 300, height: 32 },
      weight: 1,
    };

    expect(dockSide('bottom', barOnly, [composer, tabs])).toBe('top');
    expect(dockSide('top', barOnly, [composer, tabs])).toBe('top');
  });

  it('stays at the bottom over ordinary controls', () => {
    const rows = {
      box: { left: 280, top: 600, width: 1160, height: 300 },
      weight: 1,
    };

    expect(dockSide('bottom', withSummary, [rows])).toBe('bottom');
    expect(dockSide('top', withSummary, [rows])).toBe('bottom');
  });

  it('stays where it is when both sides cover the same', () => {
    const editor = {
      box: { left: 0, top: 0, width: 1440, height: 900 },
      weight: KEEP_CLEAR,
    };

    expect(dockSide('top', barOnly, [editor])).toBe('top');
    expect(dockSide('bottom', barOnly, [editor])).toBe('bottom');
  });

  it('returns to the bottom as soon as it is free again', () => {
    expect(dockSide('top', barOnly, [composer])).toBe('top');
    expect(dockSide('top', barOnly, [])).toBe('bottom');
  });

  it('clears the dock of a phone through the bottom inset', () => {
    const zones = dockZones(
      { width: 374, height: 52 },
      undefined,
      PHONE,
      { top: 8, bottom: 140 },
      8
    );

    expect(zones.bottom).toEqual([
      { left: 8, top: 652, width: 374, height: 52 },
    ]);
  });
});

describe('obstruction', () => {
  it('weighs every covered pixel', () => {
    const box = { left: 0, top: 0, width: 10, height: 10 };
    const half = { left: 5, top: 0, width: 10, height: 10 };

    expect(obstruction([box], [{ box: half, weight: 1 }])).toBe(50);
    expect(obstruction([box], [{ box: half, weight: KEEP_CLEAR }])).toBe(
      50 * KEEP_CLEAR
    );
    expect(obstruction([box], [])).toBe(0);
  });
});

describe('overlapArea', () => {
  it('is the shared area, and nothing for boxes that only touch', () => {
    const box = { left: 0, top: 0, width: 100, height: 100 };

    expect(
      overlapArea(box, { left: 50, top: 50, width: 100, height: 100 })
    ).toBe(2500);
    expect(overlapArea(box, { left: 100, top: 0, width: 50, height: 50 })).toBe(
      0
    );
  });
});
