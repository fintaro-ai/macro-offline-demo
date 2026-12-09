/** The desk's own width decides whether windows take halves. */
import { describe, expect, it } from 'vitest';
import { canHalves, DESK_HALVES_MIN_WIDTH } from './desk-fit';

describe('canHalves', () => {
  it('allows halves on a wide page with a wide desk', () => {
    expect(canHalves(1600, 1600 - 232 - 320)).toBe(true);
    expect(canHalves(1920, 1368)).toBe(true);
  });

  it('refuses them when the panel and the launcher leave the desk too narrow', () => {
    // A 1100 px page, launcher 200 px, panel 280 px: a 620 px desk.
    expect(canHalves(1100, 620)).toBe(false);
    expect(canHalves(1280, 1280 - 232 - 320)).toBe(false);
    // The panel closed gives the desk back its room.
    expect(canHalves(1100, 1100 - 200)).toBe(true);
  });

  it("refuses them below the window layer's page width, whatever the desk", () => {
    expect(canHalves(1023, 1000)).toBe(false);
    expect(canHalves(768, 768)).toBe(false);
  });

  it('refuses them on a desk not measured yet', () => {
    expect(canHalves(1440, 0)).toBe(false);
  });

  it('takes the boundary as wide enough', () => {
    expect(canHalves(1280, DESK_HALVES_MIN_WIDTH)).toBe(true);
    expect(canHalves(1280, DESK_HALVES_MIN_WIDTH - 1)).toBe(false);
  });
});
