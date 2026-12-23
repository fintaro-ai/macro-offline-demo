/**
 * Where the figure floats and how large it is: in the corner beside the
 * work, or large beside an act's card. Pure.
 */
import type { Size } from './world-pose';

/** The canvas' shape, in CSS pixels at scale 1. */
export const FIGURE_SIZE: Size = { width: 208, height: 240 };

export type FigurePlace = {
  /** The figure's middle, in window pixels. */
  x: number;
  y: number;
  scale: number;
};

/** The window's height the sizes are drawn for. */
const DESIGN_HEIGHT = 720;
const CORNER = { right: 2, bottom: 4, scale: 1.16 };
const CARD = { x: 0.775, y: 0.51, scale: 2.45 };
/** On a narrow window the figure stays small, and out of the text. */
const NARROW_PX = 720;
const NARROW_SCALE = 0.56;
const NARROW_CARD = { x: 0.5, y: 0.7, scale: 1.25 };

/** Beside the visitor's own work: small, at the window's edge (`ui/coach.tsx`). */
const COACH = { right: 10, edge: 8, scale: 0.6 };
/** The middle of the coach's column, from the window's right edge. */
const COLUMN_MIDDLE = 140;

/** Where the coach is: along the lower or upper edge, or a column on the right. */
export type CoachSide = 'bottom' | 'top' | 'right';

type Spot = 'corner' | 'card' | 'coach';

export function figurePlace(
  spot: Spot,
  view: Size,
  side: CoachSide = 'bottom'
): FigurePlace {
  const narrow = view.width < NARROW_PX;
  const unit = Math.min(Math.max(view.height / DESIGN_HEIGHT, 0.7), 1.6);
  if (spot === 'coach') {
    const scale = COACH.scale * Math.min(unit, 1.25);
    const half = (FIGURE_SIZE.height * scale) / 2;
    return {
      x:
        side === 'right'
          ? view.width - COLUMN_MIDDLE * unit
          : view.width - COACH.right - (FIGURE_SIZE.width * scale) / 2,
      y:
        side === 'bottom' ? view.height - COACH.edge - half : COACH.edge + half,
      scale,
    };
  }
  if (spot === 'card') {
    const card = narrow ? NARROW_CARD : CARD;
    return {
      x: view.width * card.x,
      y: view.height * card.y,
      scale: card.scale * (narrow ? 1 : unit),
    };
  }
  const scale = narrow ? NARROW_SCALE : unit * CORNER.scale;
  return {
    x: view.width - CORNER.right - (FIGURE_SIZE.width * scale) / 2,
    y: view.height - CORNER.bottom - (FIGURE_SIZE.height * scale) / 2,
    scale,
  };
}

/** How far the figure gets towards its place in a second. */
const PACE = 4.6;

export function followPlace(
  from: FigurePlace,
  to: FigurePlace,
  seconds: number
): FigurePlace {
  const share = 1 - Math.exp(-PACE * Math.max(seconds, 0));
  const go = (a: number, b: number) => a + (b - a) * share;
  return {
    x: go(from.x, to.x),
    y: go(from.y, to.y),
    scale: go(from.scale, to.scale),
  };
}

/** What the canvas is drawn at: a few steps, so it is not resized all the time. */
const DRAWN_STEPS = [0.6, 1.2, 1.8, 2.5, 4];

export function drawnScale(...scales: number[]): number {
  const largest = Math.max(...scales);
  return (
    DRAWN_STEPS.find((step) => step >= largest - 0.02) ??
    DRAWN_STEPS[DRAWN_STEPS.length - 1]
  );
}
