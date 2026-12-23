/** Which cases of a tutorial this browser's visitor has done, by themselves. */
import { z } from 'zod';
import { DEMO_STORAGE_PREFIX } from '../../../store/meta';
import { HELP_LEVELS, type HelpLevel } from './turn';

const progressSchema = z.object({
  /** By act: the least help the visitor needed for it so far. */
  done: z.record(z.string(), z.enum(HELP_LEVELS)),
});

export type LessonProgress = z.infer<typeof progressSchema>;

const NOTHING: LessonProgress = { done: {} };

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

export function rememberCase(
  showId: string,
  actId: string,
  help: HelpLevel
): void {
  const { done } = lessonProgress(showId);
  const next: LessonProgress = {
    done: { ...done, [actId]: lessHelp(help, done[actId]) },
  };
  try {
    localStorage.setItem(keyOf(showId), JSON.stringify(next));
  } catch {
    // Without storage the ticks last until the reload.
  }
}
