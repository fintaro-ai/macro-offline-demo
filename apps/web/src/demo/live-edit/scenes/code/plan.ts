/**
 * Step builders the code and HTML scenes share, so a scene reads as what the
 * agent does (write a part of the file, go to a place in it, select a phrase
 * and type over it, run it, refresh the preview) and not as step plumbing.
 * Pure data: nothing here touches a page. The ops they make are the ones
 * `adapters/text-doc.ts` and `adapters/text-file.ts` document.
 *
 * Source text is written once as lines. A line is a string used in both
 * languages (code), or a `[de, en]` pair (a comment, a visible label), so the
 * two versions of a part stay line for line the same shape.
 */
import type { LiveText, PlanStep, TypingPace } from '../../types';

/** The one file of a text scene; the caret decides where typed text goes. */
export const MAIN = 'main';

export type SrcLine = string | readonly [de: string, en: string];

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

/** Lines of source as a `LiveText`; every line ends with a newline unless `end` is false. */
export function src(lines: readonly SrcLine[], end = true): LiveText {
  const pick = (index: 0 | 1) =>
    lines
      .map((line) => (typeof line === 'string' ? line : line[index]))
      .join('\n') + (end ? '\n' : '');
  return { de: pick(0), en: pick(1) };
}

/** Types a part of the file at the agent's caret. */
export function write(
  words: LiveText,
  pace: TypingPace = 'brisk',
  slips = true
): PlanStep {
  return {
    kind: 'type',
    target: MAIN,
    text: words,
    pace,
    ...(slips ? {} : { slips: false }),
  };
}

/** The caret goes to the end of the file. */
export function toEnd(): PlanStep {
  return { kind: 'op', op: { kind: 'goto', to: 'end' } };
}

/** The caret goes right behind a phrase of the file. */
export function after(find: LiveText | string, occurrence?: number): PlanStep {
  return {
    kind: 'op',
    op: { kind: 'goto', after: find, ...(occurrence ? { occurrence } : {}) },
  };
}

/** The caret goes right in front of a phrase of the file. */
export function before(find: LiveText | string, occurrence?: number): PlanStep {
  return {
    kind: 'op',
    op: { kind: 'goto', before: find, ...(occurrence ? { occurrence } : {}) },
  };
}

/** Selects a phrase; the next typed text replaces it. */
export function select(find: LiveText | string, occurrence?: number): PlanStep {
  return {
    kind: 'op',
    op: { kind: 'select', find, ...(occurrence ? { occurrence } : {}) },
  };
}

/** The preview of an HTML page shows what is written so far. */
export function refresh(): PlanStep {
  return { kind: 'op', op: { kind: 'preview' } };
}

export type PanelTone = 'info' | 'ok' | 'fail' | 'dim';
export type PanelLineSpec = { text: LiveText; tone?: PanelTone };
export type PanelState = 'running' | 'passed' | 'failed';

/** One line of terminal output. */
export function out(words: LiveText | string, tone: PanelTone = 'info') {
  return {
    text: typeof words === 'string' ? text(words, words) : words,
    tone,
  } satisfies PanelLineSpec;
}

/** Shows the run panel with exactly these lines. */
export function panelShow(
  title: LiveText,
  state: PanelState,
  lines: readonly PanelLineSpec[]
): PlanStep {
  return { kind: 'op', op: { kind: 'panel', title, state, lines } };
}

/** Adds lines to the run panel, and sets its state when given. */
export function panelAdd(
  lines: readonly PanelLineSpec[],
  state?: PanelState
): PlanStep {
  return {
    kind: 'op',
    op: { kind: 'panel', append: true, lines, ...(state ? { state } : {}) },
  };
}

/** Shows the other file on a phone (the parallel scene; no-op on a desktop). */
export function showFile(file: 'code' | 'docs'): PlanStep {
  return { kind: 'op', op: { kind: 'show', file } };
}
