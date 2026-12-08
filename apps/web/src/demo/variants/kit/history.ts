/**
 * A UI kit's undo and redo over whole snapshots of its state, and the
 * session's log of what happened, kit-agnostic. Pure: the kit's shell keeps
 * one and feeds it copies. (A floating frame's window arrangement keeps its
 * own undo, `float/float-store.ts`.)
 */

export const UNDO_LIMIT = 35;
export const LOG_LIMIT = 60;

export type UndoStacks<T> = { undo: T[]; redo: T[] };

export function emptyStacks<T>(): UndoStacks<T> {
  return { undo: [], redo: [] };
}

/** Before a change: remember `before` and forget what could be redone. */
export function recordChange<T>(
  stacks: UndoStacks<T>,
  before: T
): UndoStacks<T> {
  const undo = [...stacks.undo, before].slice(-UNDO_LIMIT);
  return { undo, redo: [] };
}

/** Steps back: the snapshot to restore, or undefined when nothing is left. */
export function undoChange<T>(
  stacks: UndoStacks<T>,
  current: T
): { stacks: UndoStacks<T>; restore: T } | undefined {
  const restore = stacks.undo.at(-1);
  if (restore === undefined) return undefined;
  return {
    stacks: { undo: stacks.undo.slice(0, -1), redo: [...stacks.redo, current] },
    restore,
  };
}

export function redoChange<T>(
  stacks: UndoStacks<T>,
  current: T
): { stacks: UndoStacks<T>; restore: T } | undefined {
  const restore = stacks.redo.at(-1);
  if (restore === undefined) return undefined;
  return {
    stacks: { undo: [...stacks.undo, current], redo: stacks.redo.slice(0, -1) },
    restore,
  };
}

export type LogEntry = {
  id: number;
  title: string;
  detail: string;
  at: Date;
};

/** Newest first, at most `LOG_LIMIT`. */
export function appendLog(
  log: readonly LogEntry[],
  entry: Omit<LogEntry, 'id'>
): LogEntry[] {
  const id = (log[0]?.id ?? 0) + 1;
  return [{ ...entry, id }, ...log].slice(0, LOG_LIMIT);
}
