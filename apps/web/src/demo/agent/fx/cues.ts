/**
 * What a script tells the effects layer beyond the cursor: the chapter card
 * on screen, what just happened (the recap), the result to highlight and the
 * item being dragged. Scripts raise these through the steps in `steps.ts`;
 * the layer (`agent-fx.tsx`) draws them. One per page, like the agent.
 */
import { createStore } from 'solid-js/store';

export type IntroCard = {
  kind: 'intro';
  /** The chapter's place in the tour, from 1. */
  index: number;
  count: number;
  title: string;
  summary: string;
  /** What the visitor is about to see, at most three lines. */
  bullets: readonly string[];
  /** How long the chapter plays at speed 1; the card divides it by the run's speed. */
  durationMs: number;
  /** How long the card stays; draws its countdown. */
  holdMs: number;
};

export type OutroCard = {
  kind: 'outro';
  title: string;
  /** What the chapter did, newest last. */
  recaps: readonly string[];
  /** The chapter that follows. */
  next: string;
  holdMs: number;
};

export type ChapterCard = IntroCard | OutroCard;

export type Recap = { id: number; text: string };

/** An element with a number that tells its showings apart. */
export type Marked = { id: number; element: Element };

/**
 * The shortcut the agent is pressing, drawn large in the app's hotkey style:
 * one entry per press of a sequence ("g", then "h"), the one pressed now lit.
 */
export type KeysCue = {
  id: number;
  /** The registry hotkeys of the sequence, in order. */
  hotkeys: readonly string[];
  /** The press down now, from 0; -1 before the first and after the last. */
  pressed: number;
  /** What the shortcut does, in the interface language. */
  title: string;
};

export type FxCues = {
  card: ChapterCard | undefined;
  /** What happened in this run; the newest shows as the recap chip. */
  recaps: Recap[];
  /** The new or changed item; pulses once. */
  result: Marked | undefined;
  /** A counter that just went up, and by how much. */
  gain: (Marked & { amount: number }) | undefined;
  /** The item the cursor drags; its ghost follows the cursor. */
  carried: Element | undefined;
  /** The shortcut being shown, large, while the agent presses it. */
  keys: KeysCue | undefined;
  /** What the cursor shows now is something the viewer does, not the agent. */
  viewersPart: boolean;
};

const [cues, setCues] = createStore<FxCues>({
  card: undefined,
  recaps: [],
  result: undefined,
  gain: undefined,
  carried: undefined,
  keys: undefined,
  viewersPart: false,
});

let lastId = 0;

function nextId(): number {
  lastId += 1;
  return lastId;
}

export const fxCues: FxCues = cues;

export function showCard(card: ChapterCard): void {
  setCues('card', card);
}

export function hideCard(): void {
  setCues('card', undefined);
}

export function addRecap(text: string): void {
  setCues('recaps', (recaps) => [...recaps, { id: nextId(), text }]);
}

export function highlightResult(element: Element): void {
  setCues('result', { id: nextId(), element });
}

export function showGain(element: Element, amount: number): void {
  setCues('gain', { id: nextId(), element, amount });
}

export function showKeys(hotkeys: readonly string[], title: string): void {
  setCues('keys', { id: nextId(), hotkeys, pressed: -1, title });
}

/** Lights the press down now; -1 lets them all go. */
export function pressKeysCue(index: number): void {
  if (cues.keys) setCues('keys', 'pressed', index);
}

export function hideKeys(): void {
  setCues('keys', undefined);
}

export function showViewersPart(on: boolean): void {
  setCues('viewersPart', on);
}

export function carry(element: Element | undefined): void {
  setCues('carried', element);
}

/**
 * The run stopped working (it ended, was stopped, paused or taken over):
 * nothing that marks its work stays on the page. The recaps stay for the
 * summary.
 */
export function clearMarks(): void {
  setCues({
    result: undefined,
    gain: undefined,
    carried: undefined,
    keys: undefined,
  });
}

/** A new run starts with nothing on screen. */
export function resetCues(): void {
  setCues({
    card: undefined,
    recaps: [],
    result: undefined,
    gain: undefined,
    carried: undefined,
    keys: undefined,
    viewersPart: false,
  });
}
