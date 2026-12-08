/**
 * Where the pilot's cursor label sits: on the window of the module its
 * running step works in. Pure: the shell passes the frame's windows (boxes
 * as shares of the desk) and the desk's size in pixels, and draws the label
 * on the page above the frame, where no pointer reaches it.
 */
import type { VariantWindowInfo } from '../frame-messages';
import { TITLE_HEIGHT } from '../kit/float/geometry';
import { windowOf } from '../kit/window-wait';
import { type PilotTask, runningStep } from './pilot';
import { planOf } from './pilot-plans';

/** The label sits this far below the window's title bar. */
export const CURSOR_DROP_PX = 12;

/** The module the task's running step works in, if it names one. */
export function targetModule(task: PilotTask | undefined): string | undefined {
  const step = task && runningStep(task);
  if (!task || !step) return undefined;
  return planOf(task.plan)?.steps.find((each) => each.id === step.id)?.module;
}

export type CursorPlace = { left: number; top: number };

/**
 * The cursor's place in the desk's pixels: over the window of `module`,
 * just inside it below the title bar, kept on the desk. None when the
 * window is not on the desk or is minimized.
 */
export function cursorPlace(
  windows: readonly VariantWindowInfo[],
  module: string | undefined,
  desk: { width: number; height: number }
): CursorPlace | undefined {
  if (!module) return undefined;
  const win = windowOf(windows, module);
  if (!win || win.state === 'min') return undefined;
  const left = (win.rect.left + win.rect.width * 0.55) * desk.width;
  const top = win.rect.top * desk.height + TITLE_HEIGHT + CURSOR_DROP_PX;
  return {
    left: Math.min(Math.max(left, 0), Math.max(desk.width - 8, 0)),
    top: Math.min(Math.max(top, 0), Math.max(desk.height - 8, 0)),
  };
}
