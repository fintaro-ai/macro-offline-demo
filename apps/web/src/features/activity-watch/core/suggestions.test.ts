import { describe, expect, it } from 'vitest';
import { mergeActivityEvents } from './blocks';
import type { ActivityEvent } from './model';
import { loggableSuggestions, suggestTimeEntries } from './suggestions';

function event(
  id: string,
  app: string,
  start: string,
  minutes: number,
  title?: string
): ActivityEvent {
  return {
    id,
    bucket: 'aw-watcher-window_host',
    app,
    start: new Date(start),
    durationSeconds: minutes * 60,
    title,
  };
}

describe('suggestTimeEntries', () => {
  it('leaves a block with no rule unassigned rather than guessing a task', () => {
    const suggestions = suggestTimeEntries(
      mergeActivityEvents([event('a', 'Figma', '2026-03-04T09:00:00', 45)])
    );

    expect(suggestions).toHaveLength(1);
    expect(suggestions[0]?.taskId).toBeNull();
    expect(loggableSuggestions(suggestions)).toEqual([]);
  });

  it('assigns the task its rule names, whatever the case', () => {
    const suggestions = suggestTimeEntries(
      mergeActivityEvents([event('a', 'Code', '2026-03-04T09:00:00', 45)]),
      [{ app: 'code', taskId: 'task-1' }]
    );

    expect(loggableSuggestions(suggestions)).toHaveLength(1);
    expect(suggestions[0]).toMatchObject({
      taskId: 'task-1',
      date: '2026-03-04',
      minutes: 45,
    });
  });

  it('never carries a window title into the entry', () => {
    const suggestions = suggestTimeEntries(
      mergeActivityEvents([
        event('a', 'Code', '2026-03-04T09:00:00', 45, 'contract-acme.md'),
      ])
    );

    expect(JSON.stringify(suggestions)).not.toContain('contract-acme');
  });

  it('caps a suggestion at a full day, which the backend refuses above', () => {
    const suggestions = suggestTimeEntries(
      mergeActivityEvents([event('a', 'Code', '2026-03-04T00:00:00', 24 * 60)])
    );

    expect(suggestions[0]?.minutes).toBe(24 * 60);
  });
});
