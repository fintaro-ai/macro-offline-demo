/**
 * Small builders the canvas scenes share, so a scene reads as what the agents
 * draw (a box, a label, an arrow) and not as step plumbing. Pure data:
 * nothing here touches a page.
 *
 * Pacing, in script milliseconds at speed 1: the cursor arrives at a shape
 * (`ARRIVE_MS`), the shape appears, its label is typed, and the agent rests a
 * moment (`REST_MS`) before the next one, so each shape reads as its own act.
 */
import type {
  CanvasBoxOp,
  CanvasLinkOp,
  CanvasTextBoxOp,
} from '../../adapters/canvas-doc';
import type { LiveText, PlanStep } from '../../types';

/** The cursor arrives before a shape appears. */
export const ARRIVE_MS = 320;
/** A rest after a finished shape. */
export const REST_MS = 380;

/** A text in both languages. */
export function text(de: string, en: string): LiveText {
  return { de, en };
}

/** What the chip says the agent is doing. */
export function status(de: string, en: string): PlanStep {
  return { kind: 'status', text: text(de, en) };
}

export function pause(ms: number): PlanStep {
  return { kind: 'wait', ms };
}

/** A shape the agent draws, with the label it types into it. */
export type DrawnBox = Omit<CanvasBoxOp, 'kind'> & { label: LiveText };

/** Draws a shape where it will stand, then types its label. */
export function drawBox(box: DrawnBox): PlanStep[] {
  const { label, ...shape } = box;
  return [
    { kind: 'move', position: { target: box.id } },
    pause(ARRIVE_MS),
    { kind: 'op', op: { kind: 'box', ...shape } satisfies CanvasBoxOp },
    pause(180),
    { kind: 'type', target: `label:${box.id}`, text: label, pace: 'brisk' },
    pause(REST_MS),
  ];
}

/** A free text the agent types (a title, a caption). */
export function drawText(
  box: Omit<CanvasTextBoxOp, 'kind'>,
  words: LiveText
): PlanStep[] {
  return [
    { kind: 'move', position: { target: box.id } },
    pause(ARRIVE_MS),
    { kind: 'op', op: { kind: 'text-box', ...box } satisfies CanvasTextBoxOp },
    { kind: 'type', target: `text:${box.id}`, text: words, pace: 'calm' },
    pause(REST_MS),
  ];
}

/** An arrow from one shape to another; it follows them when they move. */
export function drawLink(link: Omit<CanvasLinkOp, 'kind'>): PlanStep[] {
  return [
    { kind: 'move', position: { target: link.from } },
    pause(200),
    { kind: 'op', op: { kind: 'link', ...link } satisfies CanvasLinkOp },
    { kind: 'move', position: { target: link.to } },
    pause(REST_MS),
  ];
}
