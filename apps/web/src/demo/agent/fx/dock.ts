/**
 * Where a finished run docks: the side of the window its bar takes
 * (`ui/controls.tsx`) and whether its summary is still open beside it
 * (`caption-bar.tsx`). The layer measures the page and writes it
 * (`tracking.ts`, `agent-fx.tsx`); the bar and the summary read it. One per
 * page, like the agent.
 */
import { createStore } from 'solid-js/store';
import { CAPTION_HOME, type CaptionSide } from './geometry';

export type FxDock = {
  side: CaptionSide;
  /** How far the bar keeps from that side of the window, in pixels. */
  inset: number;
  /** The summary shows beside the bar; false once it has folded into it. */
  summaryOpen: boolean;
};

/** The bar's distance from the window's edge where nothing else is. */
export const DOCK_EDGE = { top: 8, bottom: 16 };

const [dock, setDock] = createStore<FxDock>({
  side: CAPTION_HOME,
  inset: DOCK_EDGE[CAPTION_HOME],
  summaryOpen: false,
});

export const fxDock: FxDock = dock;

export function placeDock(side: CaptionSide, inset: number): void {
  if (dock.side !== side || dock.inset !== inset) setDock({ side, inset });
}

/** A run is done: its summary opens beside the bar. */
export function openSummary(): void {
  setDock('summaryOpen', true);
}

/** The summary has been read, or the visitor went on: only the bar stays. */
export function foldSummary(): void {
  setDock('summaryOpen', false);
}
