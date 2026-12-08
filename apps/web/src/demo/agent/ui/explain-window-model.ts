/**
 * The agent's call window while it explains (`explain-window.tsx`): the
 * chapter's steps, the transcript of what the agent and the visitor said,
 * which parts are open, and the corner of the window that keeps clear of
 * what the cursor works on. Pure, so it is tested without a DOM.
 */
import { type Box, overlapArea, type Size } from '../fx/geometry';
import type { SceneInfo } from '../runtime/agent';

export type ExplainStepState = 'done' | 'current' | 'next';

export type ExplainStep = {
  id: string;
  title: string;
  state: ExplainStepState;
};

/** The steps of the chapter that plays: done before the current one, then to come. */
export function explainSteps(
  scenes: readonly SceneInfo[],
  currentId: string | undefined
): ExplainStep[] {
  const chapterId = scenes.find((scene) => scene.id === currentId)?.chapterId;
  const chapter = scenes.filter((scene) => scene.chapterId === chapterId);
  const current = chapter.findIndex((scene) => scene.id === currentId);
  return chapter.map((scene, index) => ({
    id: scene.id,
    title: scene.title,
    state: stepState(index, current),
  }));
}

function stepState(index: number, current: number): ExplainStepState {
  if (current < 0) return 'next';
  if (index < current) return 'done';
  return index === current ? 'current' : 'next';
}

export type TranscriptSpeaker = 'agent' | 'visitor';

export type TranscriptLine = {
  id: number;
  from: TranscriptSpeaker;
  text: string;
};

/** Enough lines to scroll back through one chapter. */
export const TRANSCRIPT_LIMIT = 40;

/**
 * The transcript with one more line. A line the same speaker just said is
 * not repeated (a step said again after a retry), and the oldest lines go
 * once there are more than `limit`.
 */
export function appendLine(
  lines: readonly TranscriptLine[],
  from: TranscriptSpeaker,
  text: string,
  limit = TRANSCRIPT_LIMIT
): readonly TranscriptLine[] {
  const said = text.trim();
  if (!said) return lines;
  const last = lines[lines.length - 1];
  if (last && last.from === from && last.text === said) return lines;
  const next = [...lines, { id: (last?.id ?? 0) + 1, from, text: said }];
  return next.length > limit ? next.slice(next.length - limit) : next;
}

/** About 170 words a minute, the pace of calm speech, at speed 1. */
export const MS_PER_WORD = 350;

/** The words of `text`, each with the space before it. */
export function wordsOf(text: string): string[] {
  return text.match(/\s*\S+/g) ?? [];
}

/**
 * How much of a line has been said `elapsedMs` after it began, word by
 * word, at the run's `speed`; all of it under reduced motion.
 */
export function spokenPart(
  text: string,
  elapsedMs: number,
  speed: number,
  reducedMotion: boolean
): string {
  const words = wordsOf(text);
  if (reducedMotion) return text;
  const perWord = MS_PER_WORD / Math.max(speed, 0.1);
  const elapsed = Math.max(0, elapsedMs);
  const count = Math.min(words.length, Math.floor(elapsed / perWord) + 1);
  return words.slice(0, count).join('');
}

/** The sentence being said: the last one of `text`, for the folded phone card. */
export function currentSentence(text: string): string {
  const trimmed = text.trim();
  let start = 0;
  for (let index = 0; index < trimmed.length - 1; index += 1) {
    if ('.!?…'.includes(trimmed[index]) && trimmed[index + 1] === ' ') {
      if (index + 2 < trimmed.length) start = index + 2;
    }
  }
  return trimmed.slice(start);
}

/**
 * What is open in the window. The phone card starts folded to one sentence;
 * the steps start closed everywhere, so the window stays small until asked.
 */
export type ExplainWindowView = {
  /** The phone card is unfolded; the desktop window always is. */
  expanded: boolean;
  transcriptOpen: boolean;
  stepsOpen: boolean;
};

export type ExplainWindowAction =
  | 'toggle-expanded'
  | 'toggle-transcript'
  | 'toggle-steps';

export function initialView(phone: boolean): ExplainWindowView {
  return { expanded: !phone, transcriptOpen: true, stepsOpen: false };
}

export function reduceView(
  view: ExplainWindowView,
  action: ExplainWindowAction
): ExplainWindowView {
  if (action === 'toggle-expanded')
    return { ...view, expanded: !view.expanded };
  if (action === 'toggle-transcript')
    return { ...view, transcriptOpen: !view.transcriptOpen };
  return { ...view, stepsOpen: !view.stepsOpen };
}

export type Corner = 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left';

/** Bottom right first, like the app's call player, then the other corners. */
export const CORNER_ORDER: readonly Corner[] = [
  'bottom-right',
  'bottom-left',
  'top-right',
  'top-left',
];

/** How far the window keeps from the window's edges. */
export type CornerInsets = { side: number; top: number; bottom: number };

/** The room kept around what the window must not cover. */
const CLEARANCE = 12;

/** Where the window lies in `corner`. */
export function cornerBox(
  corner: Corner,
  size: Size,
  viewport: Size,
  insets: CornerInsets
): Box {
  const left = corner.endsWith('left')
    ? insets.side
    : viewport.width - insets.side - size.width;
  const top = corner.startsWith('top')
    ? insets.top
    : viewport.height - insets.bottom - size.height;
  return { left, top, width: size.width, height: size.height };
}

function padded(box: Box): Box {
  return {
    left: box.left - CLEARANCE,
    top: box.top - CLEARANCE,
    width: box.width + CLEARANCE * 2,
    height: box.height + CLEARANCE * 2,
  };
}

function covered(at: Box, avoid: readonly Box[]): number {
  return avoid.reduce((sum, box) => sum + overlapArea(at, padded(box)), 0);
}

/**
 * The corner for the window: where it is while that covers nothing in
 * `avoid` (the element the cursor points at, the cursor, the app's call
 * player), so it does not jump about; else the first free corner in
 * `CORNER_ORDER`; else the one that covers least.
 */
export function pickCorner(
  current: Corner,
  size: Size,
  viewport: Size,
  avoid: readonly Box[],
  insets: CornerInsets,
  corners: readonly Corner[] = CORNER_ORDER
): Corner {
  const cover = (corner: Corner) =>
    covered(cornerBox(corner, size, viewport, insets), avoid);
  if (corners.includes(current) && cover(current) === 0) return current;
  const free = corners.find((corner) => cover(corner) === 0);
  if (free) return free;
  return corners.reduce((best, corner) =>
    cover(corner) < cover(best) ? corner : best
  );
}

/**
 * The corners a phone's window may take: above the dock first, where the
 * visitor's thumb is, else at the top when it would cover what the agent
 * works on (an option low on the screen, a sheet's form). It spans the
 * phone's width, so left and right are the same place.
 */
export const PHONE_CORNERS: readonly Corner[] = ['bottom-right', 'top-right'];

/** Where a transcript's scroll top keeps the spoken words in view. */
export function transcriptScrollTop(args: {
  /** The top of the newest line, in the log's content. */
  lineTop: number;
  /** The bottom of the newest line's spoken words, in the log's content. */
  spokenBottom: number;
  /** The log's visible height. */
  height: number;
  /** One row of text. */
  rowHeight: number;
}): number {
  const { lineTop, spokenBottom, height, rowHeight } = args;
  // The newest line from its start while its spoken words fit …
  if (spokenBottom - lineTop <= height) return lineTop;
  // … else the spoken words' last rows, whole rows from the line's start.
  const rows = Math.ceil((spokenBottom - height - lineTop) / rowHeight);
  return lineTop + rows * rowHeight;
}
