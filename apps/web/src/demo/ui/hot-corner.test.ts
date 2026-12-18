import { describe, expect, it } from 'vitest';
import {
  createHotCorner,
  HOT_CORNER_FADE_MS,
  HOT_CORNER_HIDE_MS,
  HOT_CORNER_SIZE,
  type HotCornerEnvironment,
  type HotCornerPhase,
  type HotCornerTimers,
  hotCornerAvailable,
  hotCornerMode,
  inHotCorner,
} from './hot-corner';

/** A clock the tests move by hand. */
function fakeTimers() {
  let time = 0;
  let next = 1;
  const pending = new Map<number, { at: number; run: () => void }>();
  const timers: HotCornerTimers = {
    set: (run, ms) => {
      const id = next++;
      pending.set(id, { at: time + ms, run });
      return id;
    },
    clear: (id) => {
      pending.delete(id as number);
    },
  };
  return {
    timers,
    count: () => pending.size,
    advance: (ms: number) => {
      const end = time + ms;
      for (;;) {
        const due = [...pending.entries()]
          .filter(([, entry]) => entry.at <= end)
          .sort(([, a], [, b]) => a.at - b.at)[0];
        if (!due) break;
        pending.delete(due[0]);
        time = due[1].at;
        due[1].run();
      }
      time = end;
    },
  };
}

function make(fadeMs?: () => number) {
  const clock = fakeTimers();
  const phases: HotCornerPhase[] = [];
  const corner = createHotCorner({
    timers: clock.timers,
    fadeMs,
    onPhase: (phase) => phases.push(phase),
  });
  return { clock, phases, corner };
}

describe('the hot corner zone', () => {
  const [width, height] = [1440, 900];

  it('is the square at the bottom right of the page', () => {
    expect(HOT_CORNER_SIZE).toBe(56);
    expect(inHotCorner(width - 1, height - 1, width, height)).toBe(true);
    expect(inHotCorner(width - 56, height - 56, width, height)).toBe(true);
    expect(inHotCorner(width, height, width, height)).toBe(true);
  });

  it('does not reach into the page', () => {
    expect(inHotCorner(width - 57, height - 10, width, height)).toBe(false);
    expect(inHotCorner(width - 10, height - 57, width, height)).toBe(false);
    expect(inHotCorner(10, 10, width, height)).toBe(false);
    expect(inHotCorner(width - 10, 10, width, height)).toBe(false);
    expect(inHotCorner(10, height - 10, width, height)).toBe(false);
  });

  it('is outside when the pointer left the page', () => {
    expect(inHotCorner(width + 5, height - 10, width, height)).toBe(false);
    expect(inHotCorner(width - 10, height + 5, width, height)).toBe(false);
  });
});

describe('where the hot corner exists', () => {
  const plain: HotCornerEnvironment = {
    touch: false,
    automated: false,
    clean: false,
    shellRequested: false,
    shellVisible: false,
  };

  it('exists on the plain page with a mouse', () => {
    expect(hotCornerAvailable(plain)).toBe(true);
  });

  it('never exists on touch devices', () => {
    expect(hotCornerAvailable({ ...plain, touch: true })).toBe(false);
    expect(
      hotCornerAvailable({ ...plain, touch: true, shellRequested: true })
    ).toBe(false);
  });

  it('never exists with ?demo-clean', () => {
    expect(hotCornerAvailable({ ...plain, clean: true })).toBe(false);
    expect(
      hotCornerAvailable({ ...plain, clean: true, shellRequested: true })
    ).toBe(false);
  });

  it('leaves the button to the shell when the shell shows', () => {
    expect(hotCornerAvailable({ ...plain, shellVisible: true })).toBe(false);
  });

  it('stays away under automation unless ?demo-shell asks', () => {
    expect(hotCornerAvailable({ ...plain, automated: true })).toBe(false);
    expect(
      hotCornerAvailable({ ...plain, automated: true, shellRequested: true })
    ).toBe(true);
  });
});

describe('how the corner button shows', () => {
  const plain: HotCornerEnvironment = {
    touch: false,
    automated: false,
    clean: false,
    shellRequested: false,
    shellVisible: false,
  };

  it('shows on hover in the default build and at rest in the Pages build', () => {
    expect(hotCornerMode(plain, false)).toBe('hover');
    expect(hotCornerMode(plain, true)).toBe('pinned');
  });

  it('keeps the Pages build out of touch, ?demo-clean and the shell', () => {
    expect(hotCornerMode({ ...plain, touch: true }, true)).toBe('off');
    expect(hotCornerMode({ ...plain, clean: true }, true)).toBe('off');
    expect(hotCornerMode({ ...plain, shellVisible: true }, true)).toBe('off');
  });

  it('pins it under automation only with ?demo-shell', () => {
    expect(hotCornerMode({ ...plain, automated: true }, true)).toBe('off');
    expect(
      hotCornerMode({ ...plain, automated: true, shellRequested: true }, true)
    ).toBe('pinned');
  });
});

describe('the hot corner timing', () => {
  it('shows at once when the mouse enters the zone', () => {
    const { corner, phases } = make();
    corner.hold('zone', true);
    expect(corner.phase()).toBe('shown');
    expect(phases).toEqual(['shown']);
  });

  it('fades out 1.5 s after the mouse left, then leaves the page', () => {
    const { corner, clock, phases } = make();
    corner.hold('zone', true);
    corner.hold('zone', false);

    clock.advance(HOT_CORNER_HIDE_MS - 1);
    expect(corner.phase()).toBe('shown');
    clock.advance(1);
    expect(corner.phase()).toBe('leaving');
    clock.advance(HOT_CORNER_FADE_MS - 1);
    expect(corner.phase()).toBe('leaving');
    clock.advance(1);
    expect(corner.phase()).toBe('hidden');
    expect(phases).toEqual(['shown', 'leaving', 'hidden']);
  });

  it('stays while the mouse moves from the zone onto the button', () => {
    const { corner, clock } = make();
    corner.hold('zone', true);
    corner.hold('button', true);
    corner.hold('zone', false);
    clock.advance(HOT_CORNER_HIDE_MS * 4);
    expect(corner.phase()).toBe('shown');
    corner.hold('button', false);
    clock.advance(HOT_CORNER_HIDE_MS);
    expect(corner.phase()).toBe('leaving');
  });

  it('comes back when the mouse returns before it is gone', () => {
    const { corner, clock } = make();
    corner.hold('zone', true);
    corner.hold('zone', false);
    clock.advance(HOT_CORNER_HIDE_MS + 50);
    expect(corner.phase()).toBe('leaving');
    corner.hold('zone', true);
    expect(corner.phase()).toBe('shown');
    clock.advance(HOT_CORNER_HIDE_MS * 4);
    expect(corner.phase()).toBe('shown');
    expect(clock.count()).toBe(0);
  });

  it('restarts the wait when the mouse returns and leaves again', () => {
    const { corner, clock } = make();
    corner.hold('zone', true);
    corner.hold('zone', false);
    clock.advance(HOT_CORNER_HIDE_MS - 100);
    corner.hold('zone', true);
    corner.hold('zone', false);
    clock.advance(HOT_CORNER_HIDE_MS - 100);
    expect(corner.phase()).toBe('shown');
    clock.advance(100);
    expect(corner.phase()).toBe('leaving');
  });

  it('keeps the button while the keyboard focus is on it', () => {
    const { corner, clock } = make();
    corner.hold('zone', true);
    corner.hold('focus', true);
    corner.hold('zone', false);
    clock.advance(HOT_CORNER_HIDE_MS * 4);
    expect(corner.phase()).toBe('shown');
    corner.hold('focus', false);
    clock.advance(HOT_CORNER_HIDE_MS + HOT_CORNER_FADE_MS);
    expect(corner.phase()).toBe('hidden');
  });

  it('leaves at once after the wait when the person prefers reduced motion', () => {
    const { corner, clock, phases } = make(() => 0);
    corner.hold('zone', true);
    corner.hold('zone', false);
    clock.advance(HOT_CORNER_HIDE_MS);
    expect(phases).toEqual(['shown', 'hidden']);
  });

  it('ignores repeated holds and a release without a hold', () => {
    const { corner, clock, phases } = make();
    corner.hold('zone', false);
    expect(corner.phase()).toBe('hidden');
    corner.hold('zone', true);
    corner.hold('zone', true);
    corner.hold('zone', false);
    corner.hold('zone', false);
    expect(clock.count()).toBe(1);
    expect(phases).toEqual(['shown']);
  });

  it('drops every reason and timer on reset', () => {
    const { corner, clock } = make();
    corner.hold('zone', true);
    corner.hold('awake', true);
    corner.hold('zone', false);
    corner.reset();
    expect(corner.phase()).toBe('hidden');
    expect(clock.count()).toBe(0);
    corner.hold('awake', false);
    expect(corner.phase()).toBe('hidden');
  });
});
