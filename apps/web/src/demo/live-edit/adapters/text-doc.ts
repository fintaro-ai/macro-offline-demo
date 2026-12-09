/**
 * The pure part of live editing a text file (code, HTML): a string with one
 * caret or selection per agent, and the operations an agent's steps turn into.
 * Nothing here knows a page, an editor or the demo store, so the whole
 * vocabulary is tested on plain strings, with several agents writing at once.
 *
 * The vocabulary (what a scene's `op` and `type` steps say; `target` of typed
 * text is the file and is not used to find a place, the agent's caret is):
 *
 * - `insert` / `delete` (typed text) write at the agent's caret, which is the
 *   end of the file until the agent goes elsewhere. With a selection, the
 *   first typed text replaces it, as typing over a selection does. A `delete`
 *   takes characters back from the caret (a slip being corrected).
 * - `{ kind: 'goto', to: 'start' | 'end' }`,
 *   `{ kind: 'goto', line, at?: 'start' | 'end' }` (1-based),
 *   `{ kind: 'goto', after | before: text, occurrence? }` move the caret.
 * - `{ kind: 'select', find: text, occurrence? }` and
 *   `{ kind: 'select', line }` (the line's text, not its newline) select a
 *   place without writing; `{ kind: 'erase' }` removes the selection.
 *
 * `text` is a string or a `{ de, en }` pair; the pair is read in the world's
 * language. Every other op kind (`preview`, `panel`, `show`, …) is the
 * adapter's own and never reaches this module.
 */
import { isDeleteOp, isInsertOp, type LiveLocale, pickText } from '../types';

/** A caret (anchor equals head) or a selection; offsets in UTF-16 units. */
export type Selection = { anchor: number; head: number };

/** One replacement of the document: `from`..`to` becomes `insert`. */
export type Change = { from: number; to: number; insert: string };

export type TextDoc = {
  text: string;
  selections: Map<string, Selection>;
};

export function createTextDoc(text = ''): TextDoc {
  return { text, selections: new Map() };
}

/** Where `pos` lies after `change`; a position inside the replaced text moves behind the insertion. */
export function mapPosition(
  pos: number,
  change: Change,
  stayBefore = false
): number {
  const { from, to, insert } = change;
  if (pos < from) return pos;
  if (pos === from && stayBefore && to === from) return pos;
  if (pos >= to) return pos + insert.length - (to - from);
  return from + insert.length;
}

/** Applies a change to the text and carries every selection across it. */
export function applyChange(
  doc: TextDoc,
  change: Change,
  except?: string
): void {
  doc.text =
    doc.text.slice(0, change.from) + change.insert + doc.text.slice(change.to);
  for (const [id, selection] of doc.selections) {
    if (id === except) continue;
    doc.selections.set(id, {
      anchor: mapPosition(selection.anchor, change, true),
      head: mapPosition(selection.head, change, true),
    });
  }
}

/** The change that turns `before` into `after`, as one replaced middle; none when equal. */
export function diffChange(before: string, after: string): Change | undefined {
  if (before === after) return undefined;
  let start = 0;
  const shortest = Math.min(before.length, after.length);
  while (start < shortest && before[start] === after[start]) start += 1;
  let endBefore = before.length;
  let endAfter = after.length;
  while (
    endBefore > start &&
    endAfter > start &&
    before[endBefore - 1] === after[endAfter - 1]
  ) {
    endBefore -= 1;
    endAfter -= 1;
  }
  return { from: start, to: endBefore, insert: after.slice(start, endAfter) };
}

/** The visitor changed the text: the document follows and the selections are carried across. */
export function adoptText(doc: TextDoc, text: string): void {
  const change = diffChange(doc.text, text);
  if (!change) return;
  applyChange(doc, change);
}

/** The agent's selection; a new agent starts at the end of the file. */
export function selectionOf(doc: TextDoc, agentId: string): Selection {
  const existing = doc.selections.get(agentId);
  if (existing) {
    const end = doc.text.length;
    return {
      anchor: Math.min(existing.anchor, end),
      head: Math.min(existing.head, end),
    };
  }
  const end = doc.text.length;
  return { anchor: end, head: end };
}

function setCaret(doc: TextDoc, agentId: string, pos: number): void {
  const at = Math.max(0, Math.min(pos, doc.text.length));
  doc.selections.set(agentId, { anchor: at, head: at });
}

/** Typed text lands at the caret (over the selection, if there is one). */
export function typeText(
  doc: TextDoc,
  agentId: string,
  text: string
): Change | undefined {
  if (text === '') return undefined;
  const selection = selectionOf(doc, agentId);
  const from = Math.min(selection.anchor, selection.head);
  const to = Math.max(selection.anchor, selection.head);
  const change: Change = { from, to, insert: text };
  applyChange(doc, change, agentId);
  setCaret(doc, agentId, from + text.length);
  return change;
}

/** Takes `count` characters back from the caret (or removes the selection). */
export function backspace(
  doc: TextDoc,
  agentId: string,
  count: number
): Change | undefined {
  const selection = selectionOf(doc, agentId);
  const lo = Math.min(selection.anchor, selection.head);
  const hi = Math.max(selection.anchor, selection.head);
  const change: Change =
    lo !== hi
      ? { from: lo, to: hi, insert: '' }
      : { from: Math.max(0, hi - count), to: hi, insert: '' };
  if (change.from === change.to) return undefined;
  applyChange(doc, change, agentId);
  setCaret(doc, agentId, change.from);
  return change;
}

/** Removes the agent's selection; nothing happens at a bare caret. */
export function erase(doc: TextDoc, agentId: string): Change | undefined {
  const selection = selectionOf(doc, agentId);
  if (selection.anchor === selection.head) return undefined;
  return backspace(doc, agentId, 0);
}

type Words = string | { de: string; en: string };

function wordsIn(value: unknown, locale: LiveLocale): string | undefined {
  if (typeof value === 'string') return value;
  if (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { de?: unknown }).de === 'string' &&
    typeof (value as { en?: unknown }).en === 'string'
  ) {
    return pickText(value as Exclude<Words, string>, locale);
  }
  return undefined;
}

/** The start of line `line` (1-based) and its end, without the newline. */
export function lineRange(
  text: string,
  line: number
): { from: number; to: number } | undefined {
  if (!Number.isInteger(line) || line < 1) return undefined;
  let from = 0;
  for (let current = 1; current < line; current += 1) {
    const next = text.indexOf('\n', from);
    if (next < 0) return undefined;
    from = next + 1;
  }
  const newline = text.indexOf('\n', from);
  return { from, to: newline < 0 ? text.length : newline };
}

/** The `occurrence`th (1-based) place `find` occurs in the text. */
export function findRange(
  text: string,
  find: string,
  occurrence = 1
): { from: number; to: number } | undefined {
  if (find === '') return undefined;
  let from = -1;
  for (let seen = 0; seen < Math.max(1, occurrence); seen += 1) {
    from = text.indexOf(find, from + 1);
    if (from < 0) return undefined;
  }
  return { from, to: from + find.length };
}

/** What an op changed: the new text, and where the agent now is. */
export type TextEffect = {
  /** The edit made, if any. */
  change?: Change;
  /** The agent's selection now; absent when the op was none of ours. */
  selection?: Selection;
};

/** The op kinds this module handles; the adapter routes the rest itself. */
export const TEXT_OP_KINDS = [
  'insert',
  'delete',
  'goto',
  'select',
  'erase',
] as const;

export function isTextOp(kind: string): boolean {
  return (TEXT_OP_KINDS as readonly string[]).includes(kind);
}

/**
 * Applies one op as `agentId`. An op that finds nothing (a phrase that is not
 * there) leaves the document and the caret alone and says so with `undefined`;
 * the plan's own test is what keeps a scene from relying on that.
 */
export function applyTextOp(
  doc: TextDoc,
  agentId: string,
  op: { kind: string; [field: string]: unknown },
  locale: LiveLocale
): TextEffect | undefined {
  if (isInsertOp(op)) {
    const change = typeText(doc, agentId, op.text);
    return { change, selection: selectionOf(doc, agentId) };
  }
  if (isDeleteOp(op)) {
    const change = backspace(doc, agentId, op.count);
    return { change, selection: selectionOf(doc, agentId) };
  }
  if (op.kind === 'erase') {
    const change = erase(doc, agentId);
    return { change, selection: selectionOf(doc, agentId) };
  }
  if (op.kind === 'goto') {
    const target = locateCaret(doc.text, op, locale);
    if (target === undefined) return undefined;
    setCaret(doc, agentId, target);
    return { selection: selectionOf(doc, agentId) };
  }
  if (op.kind === 'select') {
    const range = locateRange(doc.text, op, locale);
    if (!range) return undefined;
    doc.selections.set(agentId, { anchor: range.from, head: range.to });
    return { selection: selectionOf(doc, agentId) };
  }
  return undefined;
}

function locateCaret(
  text: string,
  op: { [field: string]: unknown },
  locale: LiveLocale
): number | undefined {
  if (op.to === 'start') return 0;
  if (op.to === 'end') return text.length;
  if (typeof op.line === 'number') {
    const range = lineRange(text, op.line);
    if (!range) return undefined;
    return op.at === 'end' ? range.to : range.from;
  }
  const occurrence = typeof op.occurrence === 'number' ? op.occurrence : 1;
  const after = wordsIn(op.after, locale);
  if (after !== undefined) return findRange(text, after, occurrence)?.to;
  const before = wordsIn(op.before, locale);
  if (before !== undefined) return findRange(text, before, occurrence)?.from;
  return undefined;
}

function locateRange(
  text: string,
  op: { [field: string]: unknown },
  locale: LiveLocale
): { from: number; to: number } | undefined {
  if (typeof op.line === 'number') return lineRange(text, op.line);
  const find = wordsIn(op.find, locale);
  if (find === undefined) return undefined;
  return findRange(
    text,
    find,
    typeof op.occurrence === 'number' ? op.occurrence : 1
  );
}

/** The 1-based line a position is on. */
export function lineOf(text: string, pos: number): number {
  let line = 1;
  const end = Math.min(pos, text.length);
  for (let index = text.indexOf('\n'); index >= 0 && index < end; ) {
    line += 1;
    index = text.indexOf('\n', index + 1);
  }
  return line;
}
