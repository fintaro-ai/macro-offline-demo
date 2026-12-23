/**
 * Lifts the page off the screen and moves it: the show's world is the
 * document's body with everything the app mounts in it (dialogs and menus
 * too), and the figure, the cards and the agent's cursor are drawn beside it,
 * on the document's root. The page keeps working while it is moved.
 */

import { setPartsAside } from '../../settings/access';
import type { CoachSide } from './core/figure-spot';
import {
  FULL_POSE,
  poseRadius,
  poseTransform,
  type Rect,
  samePose,
  type WorldPose,
} from './core/world-pose';
import { STAGE_ATTRIBUTE } from './layout-size';
import { foldSidebars } from './sidebars';

/** What a pose sets on the body, and `FULL_POSE` takes off again. */
const MOVED = ['transform', 'border-radius', 'opacity', 'visibility'] as const;

export function applyWorld(pose: WorldPose): void {
  const { style } = document.body;
  if (samePose(pose, FULL_POSE)) {
    for (const property of MOVED) style.removeProperty(property);
    return;
  }
  const view = { width: window.innerWidth, height: window.innerHeight };
  style.setProperty('transform', poseTransform(pose, view));
  style.setProperty('border-radius', `${poseRadius(pose)}px`);
  style.setProperty('opacity', pose.opacity.toFixed(3));
}

/** Names and films of the app's own that a show's pictures are not about. */
const SET_ASIDE = ['model-picker', 'tutorial-videos'];

let unfold: (() => void) | undefined;

/** Beside the page a column stays free, for the figure and what it asks. */
const COLUMN_ATTRIBUTE = 'data-demo-show-column';

/**
 * How the page stands once a card hides it: the app's own lists aside, and
 * narrower where the figure has its place on the right of it.
 */
export function arrangePage(coach?: CoachSide): void {
  clearSides();
  document.documentElement.toggleAttribute(COLUMN_ATTRIBUTE, coach === 'right');
}

function clearSides(): void {
  if (unfold) return;
  const showSidebars = foldSidebars();
  const showParts = setPartsAside(SET_ASIDE);
  unfold = () => {
    showSidebars();
    showParts();
  };
}

/** The page's sides are the visitor's again. */
function restoreSides(): void {
  unfold?.();
  unfold = undefined;
  document.documentElement.removeAttribute(COLUMN_ATTRIBUTE);
}

/** Puts the backdrop behind the page, or takes it away. */
export function setBackdrop(on: boolean): void {
  document.documentElement.toggleAttribute(STAGE_ATTRIBUTE, on);
}

/** Sets the stage up; returns what puts the page back as it was. */
export function raiseStage(): () => void {
  setBackdrop(true);
  return () => {
    setBackdrop(false);
    restoreSides();
    applyWorld(FULL_POSE);
  };
}

/**
 * Where an element lies on the page itself, however the page is turned: read
 * with the page put back for a moment. Nothing is painted in between.
 */
export function rectOnPage(element: Element): Rect {
  const { style } = document.body;
  const transform = style.getPropertyValue('transform');
  style.setProperty('transform', 'none');
  const { left, top, width, height } = element.getBoundingClientRect();
  style.setProperty('transform', transform);
  return { left, top, width, height };
}
