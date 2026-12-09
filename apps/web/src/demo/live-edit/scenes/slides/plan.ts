/**
 * Small builders the slides scenes share, so a scene reads as what the agent
 * does to the deck (add a slide, type a title, place a shape) and not as step
 * plumbing. Pure data: nothing here touches a page.
 *
 * Pacing, in script milliseconds at speed 1: a slide or shape appears, the
 * agent rests a moment (`REST_MS`) and then types into it, so each object
 * reads as its own act.
 */
import type {
  SlideAddOp,
  SlideAdoptOp,
  SlideChartOp,
  SlideFillOp,
  SlideFormatOp,
  SlideNotesOp,
  SlideShapeOp,
} from '../../adapters/slides-doc';
import type { LiveText, PlanStep, TypingPace } from '../../types';

/** A rest after something new appeared. */
export const REST_MS = 520;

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

/** Types a text into a shape (its whole text grows key by key). */
export function typeInto(
  shape: string,
  words: LiveText,
  pace: TypingPace = 'calm'
): PlanStep[] {
  return [
    { kind: 'type', target: `text:${shape}`, text: words, pace },
    pause(REST_MS),
  ];
}

/** Names the slide of the file the scene starts from. */
export function adopt(op: Omit<SlideAdoptOp, 'kind'>): PlanStep[] {
  return [{ kind: 'op', op: { kind: 'adopt', ...op } satisfies SlideAdoptOp }];
}

/** Adds a slide and rests a moment. */
export function addSlide(op: Omit<SlideAddOp, 'kind'>): PlanStep[] {
  return [
    { kind: 'op', op: { kind: 'slide', ...op } satisfies SlideAddOp },
    pause(REST_MS),
  ];
}

/** Adds a shape and rests a moment. */
export function addShape(op: Omit<SlideShapeOp, 'kind'>): PlanStep[] {
  return [
    { kind: 'op', op: { kind: 'shape', ...op } satisfies SlideShapeOp },
    pause(REST_MS),
  ];
}

export function format(op: Omit<SlideFormatOp, 'kind'>): PlanStep[] {
  return [
    { kind: 'op', op: { kind: 'format', ...op } satisfies SlideFormatOp },
    pause(260),
  ];
}

export function fill(shape: string, color: string): PlanStep[] {
  return [
    {
      kind: 'op',
      op: { kind: 'fill', shape, color } satisfies SlideFillOp,
    },
    pause(260),
  ];
}

export function setChart(op: Omit<SlideChartOp, 'kind'>): PlanStep[] {
  return [
    { kind: 'op', op: { kind: 'chart', ...op } satisfies SlideChartOp },
    pause(REST_MS),
  ];
}

export function notes(slide: string, words: LiveText): PlanStep[] {
  return [
    {
      kind: 'op',
      op: { kind: 'notes', slide, text: words } satisfies SlideNotesOp,
    },
    pause(260),
  ];
}
