import { describe, expect, it } from 'vitest';
import {
  appendLog,
  emptyStacks,
  recordChange,
  redoChange,
  UNDO_LIMIT,
  undoChange,
} from './history';

describe('history', () => {
  it('undoes and redoes snapshots', () => {
    let stacks = recordChange(emptyStacks<number>(), 1);
    stacks = recordChange(stacks, 2);
    const back = undoChange(stacks, 3)!;
    expect(back.restore).toBe(2);
    const forward = redoChange(back.stacks, 2)!;
    expect(forward.restore).toBe(3);
    expect(undoChange(emptyStacks<number>(), 0)).toBeUndefined();
    expect(redoChange(recordChange(back.stacks, 9), 9)).toBeUndefined();
  });

  it('keeps a bounded undo stack and newest-first log', () => {
    let stacks = emptyStacks<number>();
    for (let i = 0; i < UNDO_LIMIT + 10; i++) stacks = recordChange(stacks, i);
    expect(stacks.undo).toHaveLength(UNDO_LIMIT);
    const log = appendLog(
      appendLog([], { title: 'a', detail: '', at: new Date() }),
      {
        title: 'b',
        detail: '',
        at: new Date(),
      }
    );
    expect(log.map((entry) => entry.title)).toEqual(['b', 'a']);
  });
});
