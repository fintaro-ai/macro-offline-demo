/**
 * The parts of the real app the focus layer works on, by the structural
 * markers the app already renders (no app patch): the rail, a view's own
 * sidebar, headers and their touch islands, the phone dock and split panes.
 * Never anything that floats above the app (dialogs, sheets, menus, toasts,
 * the demo controls, the live agent): those are portaled outside these
 * parts, and a part that holds one is never dimmed (`holdsOverlay`).
 */

export const REVEAL_PARTS = [
  'rail',
  'sidebar',
  'header',
  'dock',
  'panes',
] as const;

export type RevealPart = (typeof REVEAL_PARTS)[number];

/** What each part is, as the app marks it. */
export const REVEAL_SELECTORS: Record<RevealPart, string> = {
  // The app rail, or the single sidebar that replaces it (`AppChrome`).
  rail: '[data-ui="sidebar-rail"], [data-ui="single-sidebar"]',
  // A view's own navigation (Mail's folders, the settings' sections); a
  // touch navigation sheet is a sheet and stays as it is.
  sidebar: '[data-view-shell-aside]:not([data-view-shell-navigation-sheet])',
  // Split and list headers; on touch their floating islands.
  header:
    '[data-split-header], [data-view-shell-top-bar], [data-view-shell-header], [data-header-island]',
  // The phone's floating dock.
  dock: '[data-float-region="dock"]',
  // Every split beside the first: the first holds the page.
  panes: '[data-split-pane] ~ [data-split-pane]',
};

/**
 * Where the focus modes look for focus: the parts above and every split.
 * A split out of focus is dimmed as a whole, inside the focused one only
 * the innermost regions (`regionsToDim`).
 */
export const FOCUS_REGION_SELECTOR = [
  REVEAL_SELECTORS.rail,
  '[data-view-shell-aside]:not([data-view-shell-navigation-sheet])',
  '[data-view-shell-main]',
  '[data-view-shell-list]',
  '[data-view-shell-detail]',
  '[data-split-header]',
  '[data-header-island]',
  REVEAL_SELECTORS.dock,
  '[data-split-pane]',
].join(', ');

/** Headers keep their pane's focus: they name what is in it. */
const HEADER_SELECTOR = '[data-split-header], [data-header-island]';

/** What floats above the app and is never dimmed or hidden with it. */
export const OVERLAY_SELECTOR = [
  '[role="dialog"]',
  '[role="alertdialog"]',
  '[role="menu"]',
  '[role="listbox"]',
  '[data-demo-agent-panel]',
  '[data-demo-panel]',
  '[data-demo-fx]',
  '[data-demo-agent-cursor]',
].join(', ');

/** The parts `element` lies in (a header in a second split is in two). */
export function revealPartsOf(element: Element | null): RevealPart[] {
  if (!element) return [];
  return REVEAL_PARTS.filter((part) =>
    Boolean(element.closest(REVEAL_SELECTORS[part]))
  );
}

/** The innermost focus regions: none of them holds another. */
export function focusLeaves(root: ParentNode = document): Element[] {
  const regions = [...root.querySelectorAll(FOCUS_REGION_SELECTOR)].filter(
    (region) => !region.parentElement?.closest(OVERLAY_SELECTOR)
  );
  return regions.filter(
    (region) =>
      !regions.some((other) => other !== region && region.contains(other))
  );
}

/** The innermost region holding `element`, or undefined outside them all. */
export function regionOf(element: Element | null): Element | undefined {
  return element?.closest(FOCUS_REGION_SELECTOR) ?? undefined;
}

export function holdsOverlay(region: Element): boolean {
  return region.querySelector(OVERLAY_SELECTOR) !== null;
}

/**
 * The leaves to dim while `focused` is in focus: every leaf that neither
 * holds it nor lies inside it, except its own pane's headers. Without a
 * focused region (focus is in a dialog or menu) every leaf steps back.
 * A leaf that holds an open overlay is never dimmed.
 */
export function leavesToDim(
  leaves: readonly Element[],
  focused: Element | undefined
): Element[] {
  const pane = focused?.closest('[data-split-pane]');
  return leaves.filter((leaf) => {
    if (holdsOverlay(leaf)) return false;
    if (!focused) return true;
    if (leaf.contains(focused) || focused.contains(leaf)) return false;
    if (pane && pane.contains(leaf) && leaf.matches(HEADER_SELECTOR)) {
      return false;
    }
    return true;
  });
}

const PANE_SELECTOR = '[data-split-pane]';

/**
 * What to dim while `focused` is in focus: every split that neither holds
 * it nor lies inside it, as a whole (its content is often no marked
 * region: a document, a chat, a channel), and the leaves outside those
 * splits by `leavesToDim`. A split holding an open overlay is never dimmed
 * as a whole; its leaves follow `leavesToDim`.
 */
export function regionsToDim(
  focused: Element | undefined,
  root: ParentNode = document
): Element[] {
  const panes = [...root.querySelectorAll(PANE_SELECTOR)].filter(
    (pane) =>
      !pane.parentElement?.closest(OVERLAY_SELECTOR) &&
      !holdsOverlay(pane) &&
      !(focused && (pane.contains(focused) || focused.contains(pane)))
  );
  const wholes = panes.filter(
    (pane) => !panes.some((other) => other !== pane && other.contains(pane))
  );
  const leaves = focusLeaves(root).filter(
    (leaf) => !wholes.some((pane) => pane.contains(leaf))
  );
  return [...wholes, ...leavesToDim(leaves, focused)];
}

/** Whether `point` lies within `slack` pixels of `rect`. */
export function nearRect(
  rect: { left: number; top: number; right: number; bottom: number },
  point: { x: number; y: number },
  slack: number
): boolean {
  if (rect.right <= rect.left || rect.bottom <= rect.top) return false;
  return (
    point.x >= rect.left - slack &&
    point.x <= rect.right + slack &&
    point.y >= rect.top - slack &&
    point.y <= rect.bottom + slack
  );
}
