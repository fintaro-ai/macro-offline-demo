/** Telling the person's window moves from the pilot's snaps. */
import { describe, expect, it } from 'vitest';
import type { VariantWindowInfo } from '../frame-messages';
import {
  arrangementOf,
  createArrangementWatch,
  EXPECT_MS,
} from './arrangement-watch';

function win(
  pane: string,
  patch: Partial<VariantWindowInfo> = {}
): VariantWindowInfo {
  return {
    pane,
    viewId: pane,
    title: pane,
    href: `/${pane}`,
    rect: { left: 0.1, top: 0.1, width: 0.5, height: 0.5 },
    state: 'normal',
    snap: 'none',
    active: false,
    z: 0,
    ...patch,
  };
}

const LEFT = { left: 0, top: 0, width: 0.5, height: 1 };

describe('arrangement watch', () => {
  it("takes the first report and a new window as no one's move", () => {
    const watch = createArrangementWatch();
    expect(watch.report([win('a')], 0)).toBe(false);
    expect(watch.report([win('a'), win('b')], 10)).toBe(false);
  });

  it('does not count focus, stacking or a closed window', () => {
    const watch = createArrangementWatch();
    watch.report([win('a'), win('b')], 0);
    expect(watch.report([win('b'), win('a', { active: true, z: 1 })], 10)).toBe(
      false
    );
    expect(watch.report([win('a')], 20)).toBe(false);
  });

  it('counts a window the person moved, resized, snapped or minimized', () => {
    const watch = createArrangementWatch();
    watch.report([win('a'), win('b')], 0);
    expect(
      watch.report(
        [
          win('a', { rect: { left: 0.2, top: 0.1, width: 0.5, height: 0.5 } }),
          win('b'),
        ],
        10
      )
    ).toBe(true);
    expect(watch.report([win('a', { state: 'min' }), win('b')], 20)).toBe(true);
    expect(
      watch.report(
        [win('a', { state: 'min' }), win('b', { snap: 'left', rect: LEFT })],
        30
      )
    ).toBe(true);
  });

  it('knows the snap the pilot sent when it arrives', () => {
    const watch = createArrangementWatch();
    watch.report([win('a')], 0);
    watch.expectSnap('a', 'left', 5);
    expect(watch.report([win('a', { snap: 'left', rect: LEFT })], 40)).toBe(
      false
    );
    // The same change a second time is not the pilot's.
    expect(watch.report([win('a')], 60)).toBe(true);
  });

  it("counts a snap into another zone, or of another window, as the person's", () => {
    const watch = createArrangementWatch();
    watch.report([win('a'), win('b')], 0);
    watch.expectSnap('a', 'left', 5);
    expect(
      watch.report(
        [win('a'), win('b', { snap: 'right', rect: { ...LEFT, left: 0.5 } })],
        40
      )
    ).toBe(true);
  });

  it('forgets a snap that never came', () => {
    const watch = createArrangementWatch();
    watch.report([win('a')], 0);
    watch.expectSnap('a', 'left', 0);
    expect(watch.report([win('a')], EXPECT_MS + 10)).toBe(false);
    expect(
      watch.report([win('a', { snap: 'left', rect: LEFT })], EXPECT_MS + 20)
    ).toBe(true);
  });

  it('leaves a window the page fitted to a narrow desk alone', () => {
    const watch = createArrangementWatch();
    watch.report([win('a')], 0);
    const fitted = win('a', {
      state: 'max',
      rect: { left: 0, top: 0, width: 1, height: 1 },
      unfit: { rect: win('a').rect, state: 'normal', snap: 'none' },
    });
    expect(watch.report([fitted], 10)).toBe(false);
  });

  it("writes a window's arrangement the same way each time", () => {
    expect(arrangementOf(win('a'))).toBe(
      arrangementOf(win('a', { z: 4, active: true }))
    );
    expect(arrangementOf(win('a'))).not.toBe(
      arrangementOf(win('a', { snap: 'left' }))
    );
  });
});
