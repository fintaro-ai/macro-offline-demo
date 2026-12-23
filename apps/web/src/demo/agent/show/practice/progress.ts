/** Which cases of a tutorial this browser's visitor has watched and done. */
import { createSignal } from 'solid-js';
import { z } from 'zod';
import { DEMO_STORAGE_PREFIX } from '../../../store/meta';
import { HELP_LEVELS, type HelpLevel } from './turn';

const progressSchema = z.object({
  /** By act: the least help the visitor needed for it so far. */
  done: z.record(z.string(), z.enum(HELP_LEVELS)),
  /** The acts watched to their end. */
  seen: z.array(z.string()).default([]),
});

export type LessonProgress = z.infer<typeof progressSchema>;

const NOTHING: LessonProgress = { done: {}, seen: [] };

/**
 * For the strip above a tutorial's act: the acts that were watched, by their
 * number. Undefined where no tutorial runs, whose acts come one by one.
 */
export const [seenActs, setSeenActs] = createSignal<readonly number[]>();

const keyOf = (showId: string) => `${DEMO_STORAGE_PREFIX}lesson:${showId}`;

export function lessonProgress(showId: string): LessonProgress {
  try {
    const raw = localStorage.getItem(keyOf(showId));
    const stored = progressSchema.safeParse(raw ? JSON.parse(raw) : undefined);
    return stored.success ? stored.data : NOTHING;
  } catch {
    return NOTHING;
  }
}

function lessHelp(one: HelpLevel, other: HelpLevel | undefined): HelpLevel {
  if (!other) return one;
  return HELP_LEVELS.indexOf(one) < HELP_LEVELS.indexOf(other) ? one : other;
}

function remember(showId: string, news: Partial<LessonProgress>): void {
  const next: LessonProgress = { ...lessonProgress(showId), ...news };
  try {
    localStorage.setItem(keyOf(showId), JSON.stringify(next));
  } catch {
    // Without storage nothing is ticked.
  }
}

export function rememberCase(
  showId: string,
  actId: string,
  help: HelpLevel
): void {
  const { done } = lessonProgress(showId);
  remember(showId, {
    done: { ...done, [actId]: lessHelp(help, done[actId]) },
  });
}

export function rememberSeen(showId: string, actId: string): void {
  const { seen } = lessonProgress(showId);
  if (!seen.includes(actId)) remember(showId, { seen: [...seen, actId] });
}
