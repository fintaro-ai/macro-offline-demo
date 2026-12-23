import { describe, expect, it } from 'vitest';
import {
  drawnScale,
  FIGURE_SIZE,
  figurePlace,
  followPlace,
} from './figure-spot';

const VIEWS = [
  { width: 1280, height: 720 },
  { width: 1920, height: 1080 },
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
];

describe.each(VIEWS)('at $width × $height', (view) => {
  it.each(['corner', 'card'] as const)(
    'is whole on screen in its %s',
    (spot) => {
      const { x, y, scale } = figurePlace(spot, view);
      const half = {
        width: (FIGURE_SIZE.width * scale) / 2,
        height: (FIGURE_SIZE.height * scale) / 2,
      };
      expect(x - half.width).toBeGreaterThanOrEqual(0);
      expect(x + half.width).toBeLessThanOrEqual(view.width);
      expect(y - half.height).toBeGreaterThanOrEqual(0);
      expect(y + half.height).toBeLessThanOrEqual(view.height);
    }
  );
});

it('is drawn at least as large as it is shown', () => {
  for (const scale of [0.56, 1, 1.4, 2.05, 3.2]) {
    expect(drawnScale(scale)).toBeGreaterThanOrEqual(scale - 0.02);
  }
});

it('arrives', () => {
  const [view] = VIEWS;
  const goal = figurePlace('card', view);
  let place = figurePlace('corner', view);
  for (let at = 0; at < 90; at += 1) place = followPlace(place, goal, 1 / 60);
  expect(Math.abs(place.x - goal.x)).toBeLessThan(2);
});
