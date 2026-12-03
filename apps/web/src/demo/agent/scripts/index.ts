/** The autopilot tour's chapters, in tour order: one file per chapter. */
import type { AgentChapter, AgentScene, ScriptContext } from '../core/script';
import { BRANDING_CHAPTER } from './branding';
import { HOME_AND_TASK_CHAPTER } from './home-und-aufgabe';

export const AGENT_CHAPTERS: readonly AgentChapter[] = [
  HOME_AND_TASK_CHAPTER,
  BRANDING_CHAPTER,
];

/** The chapters this layout can play. */
export function chaptersFor(touch: boolean): AgentChapter[] {
  return AGENT_CHAPTERS.filter((chapter) => chapter.touch || !touch);
}

/**
 * The scenes of the tour, or of one chapter, each marked with its chapter so
 * the controls can show and choose it.
 */
export function tourScenes(
  context: ScriptContext,
  chapterId?: string
): AgentScene[] {
  return chaptersFor(context.touch)
    .filter((chapter) => chapterId === undefined || chapter.id === chapterId)
    .flatMap((chapter) =>
      chapter.build(context).map((entry) => ({
        ...entry,
        id: `${chapter.id}:${entry.id}`,
        chapterId: chapter.id,
        chapterTitle: context.t(chapter.titleKey),
      }))
    );
}
