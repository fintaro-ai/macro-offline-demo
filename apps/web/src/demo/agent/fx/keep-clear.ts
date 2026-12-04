/**
 * What the finished run's bar and summary must not lie on: the control the
 * run worked on last, a composer, a primary action, and on a phone the dock
 * with what floats above it. Reads the page; `geometry.ts` decides from the
 * boxes found here which side of the window the dock takes.
 */
import { AGENT_UI_ATTRIBUTE } from '../runtime/targets';
import {
  type Box,
  KEEP_CLEAR,
  type Obstacle,
  overlapArea,
  type Size,
} from './geometry';

/** Where text goes in: a composer, a search field, a form field. */
const TEXT_ENTRY = [
  'textarea',
  '[contenteditable]:not([contenteditable="false"])',
  '[role="textbox"]',
  'input:not([type="checkbox"], [type="radio"], [type="range"], [type="file"], [type="hidden"], [type="button"], [type="submit"], [type="color"])',
].join(', ');

/** A view's main action, and the phone's dock. */
const PRIMARY_ACTION = [
  '[data-variant="primary"]',
  '[data-variant="accent"]',
  'button[type="submit"]',
  '[data-mobile-dock-island]',
].join(', ');

const CONTROL = [
  'a[href]',
  'button',
  'select',
  'summary',
  '[role="button"]',
  '[role="link"]',
  '[role="tab"]',
  '[role="menuitem"]',
  '[role="option"]',
  '[role="checkbox"]',
  '[role="switch"]',
].join(', ');

/** The phone's chrome at the bottom edge: the dock and what floats above it. */
const BOTTOM_CHROME = '[data-float-region]';

/**
 * What is taller than this share of the window is a part of the page (a
 * document's editor, a pane the run pointed at), not a control: the dock
 * covers a strip of it on either side.
 */
const PAGE_PART_SHARE = 0.4;

function boxOf(element: Element): Box | undefined {
  if (!element.isConnected) return undefined;
  const rect = element.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return undefined;
  return {
    left: rect.left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
  };
}

function inAgentUi(element: Element): boolean {
  return element.closest(`[${AGENT_UI_ATTRIBUTE}]`) !== null;
}

/** The part of `box` that lies in the first of `zones` it touches. */
function sharedPart(box: Box, zones: readonly Box[]): Box | undefined {
  for (const zone of zones) {
    if (overlapArea(box, zone) === 0) continue;
    const left = Math.max(box.left, zone.left);
    const top = Math.max(box.top, zone.top);
    return {
      left,
      top,
      width: Math.min(box.left + box.width, zone.left + zone.width) - left,
      height: Math.min(box.top + box.height, zone.top + zone.height) - top,
    };
  }
  return undefined;
}

/**
 * Whether the visitor would reach `element` at the middle of `part`, were
 * the agent's own layer not there: something under a dialog or scrolled
 * behind a header is not in anybody's way.
 */
function reachableAt(element: Element, part: Box): boolean {
  const under = document
    .elementsFromPoint(part.left + part.width / 2, part.top + part.height / 2)
    .find((hit) => !inAgentUi(hit));
  return under !== undefined && (element.contains(under) || under === element);
}

function isPagePart(box: Box, viewport: Size): boolean {
  return box.height > viewport.height * PAGE_PART_SHARE;
}

function weightOf(element: Element, box: Box, viewport: Size): number {
  if (element.matches(PRIMARY_ACTION)) return KEEP_CLEAR;
  if (!element.matches(TEXT_ENTRY)) return 1;
  return isPagePart(box, viewport) ? 0 : KEEP_CLEAR;
}

/**
 * The page's controls that lie in one of `zones`, each with what covering it
 * costs. `worked` are the elements the run worked on last: they must stay
 * clear whatever kind of control they are.
 */
export function obstaclesIn(
  zones: readonly Box[],
  worked: readonly (Element | undefined)[],
  viewport: Size
): Obstacle[] {
  const obstacles: Obstacle[] = [];

  for (const element of worked) {
    const box = element && boxOf(element);
    if (box && !isPagePart(box, viewport) && sharedPart(box, zones)) {
      obstacles.push({ box, weight: KEEP_CLEAR });
    }
  }

  const selector = `${TEXT_ENTRY}, ${PRIMARY_ACTION}, ${CONTROL}`;
  for (const element of document.querySelectorAll(selector)) {
    const box = boxOf(element);
    const part = box && sharedPart(box, zones);
    if (!box || !part || inAgentUi(element)) continue;

    const weight = weightOf(element, box, viewport);
    if (weight > 0 && reachableAt(element, part)) {
      obstacles.push({ box, weight });
    }
  }
  return obstacles;
}

/**
 * How far the phone's dock and what floats above it (a composer, the New
 * button) reach up from the window's bottom edge; 0 without them.
 */
export function bottomChromeHeight(viewport: Size): number {
  let top = viewport.height;
  for (const region of document.querySelectorAll(BOTTOM_CHROME)) {
    const box = boxOf(region);
    // A dock at the window's side is no bottom chrome.
    if (!box || box.top < viewport.height / 2) continue;
    top = Math.min(top, box.top);
  }
  return viewport.height - top;
}
