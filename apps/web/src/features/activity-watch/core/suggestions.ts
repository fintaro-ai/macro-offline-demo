import { dayKey } from './coverage';
import type { ActivityBlock, TimeEntrySuggestion } from './model';
import { MAX_ENTRY_MINUTES } from './model';

/** An app mapped to the task its activity usually belongs to. */
export type TaskRule = {
  /** Matched against the block's app, case-insensitively and whole. */
  app: string;
  taskId: string;
};

function taskForApp(app: string, rules: readonly TaskRule[]): string | null {
  const match = rules.find(
    (rule) => rule.app.toLowerCase() === app.toLowerCase()
  );
  return match ? match.taskId : null;
}

/**
 * Offer each block as a time entry. A block with no rule keeps `taskId: null`:
 * `TimeEntry` requires a task, so that suggestion stays unloggable until a
 * person picks one, and this never guesses.
 *
 * Window titles are left out on purpose. A title names documents, people and
 * sites, and a logged note is read by whoever can read the task.
 */
export function suggestTimeEntries(
  blocks: readonly ActivityBlock[],
  rules: readonly TaskRule[] = []
): TimeEntrySuggestion[] {
  return blocks.map((block) => ({
    blockId: block.id,
    taskId: taskForApp(block.app, rules),
    date: dayKey(block.start),
    minutes: Math.min(block.minutes, MAX_ENTRY_MINUTES),
    app: block.app,
  }));
}

/** The suggestions a person could log right now: the ones that have a task. */
export function loggableSuggestions(
  suggestions: readonly TimeEntrySuggestion[]
): TimeEntrySuggestion[] {
  return suggestions.filter((suggestion) => suggestion.taskId !== null);
}
