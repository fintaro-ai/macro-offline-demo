/**
 * Tells the person's window arrangements from the pilot's. The frame keeps
 * one undo stack over every arrangement, whoever made it, so the pilot may
 * take back only what lies on top of it that is its own. The shell feeds
 * this each report of the frame's windows (`VARIANT_WINDOWS`) and tells it
 * before the pilot snaps one: a window whose box, state or snap changed in a
 * report, other than the one the pilot is known to have snapped, is the
 * person's doing. Windows that only opened, closed, came to the front or
 * were fitted to a narrow page are not arrangements. Pure apart from the
 * clock it is given.
 */
import type { VariantWindowInfo } from '../frame-messages';
import type { SnapZone } from '../kit/float/geometry';

/** A snap the pilot sent is expected in a report within this long. */
export const EXPECT_MS = 2000;

/** What a report says of a window's arrangement, as a comparable string. */
export function arrangementOf(win: VariantWindowInfo): string {
  const { left, top, width, height } = win.rect;
  const box = [left, top, width, height].map((n) => n.toFixed(3)).join(',');
  return `${box}|${win.state}|${win.snap}`;
}

export type ArrangementWatch = {
  /** The pilot is about to snap window `pane` into `zone`. */
  expectSnap: (pane: string, zone: SnapZone, at: number) => void;
  /**
   * A report of the windows, back to front. True when the person changed
   * the arrangement of a window that was already on the desk.
   */
  report: (windows: readonly VariantWindowInfo[], at: number) => boolean;
};

export function createArrangementWatch(): ArrangementWatch {
  let known = new Map<string, string>();
  let seen = false;
  const expected = new Map<string, { zone: SnapZone; until: number }>();
  return {
    expectSnap: (pane, zone, at) => {
      expected.set(pane, { zone, until: at + EXPECT_MS });
    },
    report: (windows, at) => {
      const next = new Map<string, string>();
      let person = false;
      for (const win of windows) {
        const now = arrangementOf(win);
        next.set(win.pane, now);
        const before = known.get(win.pane);
        // A new window, or the first report: nothing to compare with.
        if (!seen || before === undefined || before === now) continue;
        // The page's width fitted the window: not anyone's arrangement.
        if (win.unfit) continue;
        const asked = expected.get(win.pane);
        if (asked && at <= asked.until && win.snap === asked.zone) {
          expected.delete(win.pane);
          continue;
        }
        person = true;
      }
      for (const [pane, asked] of expected) {
        if (at > asked.until) expected.delete(pane);
      }
      known = next;
      seen = true;
      return person;
    },
  };
}
