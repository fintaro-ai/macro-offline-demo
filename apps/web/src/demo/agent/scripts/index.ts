/** The autopilot tour's chapters, in tour order: one file per chapter. */
import { DEMO_PACK } from '../../seed/world';
import { demoChapterOffered } from '../../settings/access';
import type {
  AgentChapter,
  AgentScene,
  AgentScript,
  ScriptContext,
} from '../core/script';
import { withChapterCards } from '../fx/steps';
import { DEFAULT_PERSONA, personaParams } from '../persona/persona';
import { AGENT_SCREEN_CHAPTER } from './agent-bildschirm';
import { AGENTS_CHAPTER } from './agenten';
import { NOTIFICATIONS_CHAPTER } from './benachrichtigungen';
import { BRANDING_CHAPTER } from './branding';
import { CRM_CHAPTER } from './crm';
import { DATABASES_CHAPTER } from './datenbanken';
import { TAILOR_CHAPTER } from './demo-anpassen';
import { DEMO_WORLD_CHAPTER } from './demo-welt';
import { DOCUMENTS_CHAPTER } from './dokumente';
import { TYPING_CHAPTER } from './durchtippen';
import { MAIL_CHAPTER } from './e-mail';
import { SETTINGS_CHAPTER } from './einstellungen';
import { FINTARO_OFFER_CHAPTER } from './fintaro-angebot';
import { FINTARO_MAIL_CHAPTER } from './fintaro-postfach';
import { FINTARO_BOOKING_CHAPTER } from './fintaro-termin';
import { WHOLE_PROCESS_CHAPTER } from './gesamter-ablauf';
import { HOME_AND_TASK_CHAPTER } from './home-und-aufgabe';
import { CALENDAR_CHAPTER } from './kalender';
import { CHANNELS_CHAPTER } from './kanaele';
import { AI_CHAPTER } from './ki-assistent';
import { KIRA_DAY_SHOW } from './kira-tag';
import { ONBOARDING_CHAPTER } from './onboarding';
import { PROJECTS_CHAPTER } from './projekte-und-board';
import { ROUTINES_CHAPTER } from './routinen';
import { SEARCH_CHAPTER } from './suche';
import { KEYBOARD_CHAPTER } from './tastatur';
import { TEAM_CHAPTER } from './team-und-freigaben';

/**
 * Grouped by area, so the tour moves on to the next area instead of coming
 * back: Home and Tasks, Drive, Mail (with the trained assistant's chapters,
 * the last of which books in the calendar), Calendar, Channels, CRM, the
 * workspace-wide features, the team, and the demo's own settings last. The
 * typing tour leads the list but is played on request only (`inTour`).
 */
export const AGENT_CHAPTERS: readonly AgentChapter[] = [
  TYPING_CHAPTER,
  HOME_AND_TASK_CHAPTER,
  PROJECTS_CHAPTER,
  DOCUMENTS_CHAPTER,
  MAIL_CHAPTER,
  FINTARO_MAIL_CHAPTER,
  FINTARO_OFFER_CHAPTER,
  FINTARO_BOOKING_CHAPTER,
  WHOLE_PROCESS_CHAPTER,
  CALENDAR_CHAPTER,
  CHANNELS_CHAPTER,
  CRM_CHAPTER,
  SEARCH_CHAPTER,
  KEYBOARD_CHAPTER,
  AI_CHAPTER,
  AGENTS_CHAPTER,
  AGENT_SCREEN_CHAPTER,
  ROUTINES_CHAPTER,
  DATABASES_CHAPTER,
  TEAM_CHAPTER,
  NOTIFICATIONS_CHAPTER,
  SETTINGS_CHAPTER,
  BRANDING_CHAPTER,
  DEMO_WORLD_CHAPTER,
  TAILOR_CHAPTER,
  ONBOARDING_CHAPTER,
  KIRA_DAY_SHOW,
];

/** The chapters this layout can play. */
export function chaptersFor(touch: boolean): AgentChapter[] {
  // A chapter that shows a part the demo hides (../../settings) is not offered.
  return AGENT_CHAPTERS.filter(
    (chapter) =>
      (chapter.touch || !touch) &&
      (chapter.world === undefined || chapter.world === DEMO_PACK.id) &&
      demoChapterOffered(chapter.id)
  );
}

/** The chapter this layout and world offer as a tutorial, to see and to do. */
export function lessonChapter(touch: boolean): AgentChapter | undefined {
  return chaptersFor(touch).find((chapter) => chapter.lesson !== undefined);
}

/** A scene as the run knows it: which chapter it is of, and its id there. */
function chapterScene(
  { id, titleKey }: AgentChapter,
  context: ScriptContext,
  entry: AgentScene
): AgentScene {
  // Titles name the persona ("Kira lernt: …").
  const named = personaParams(context.persona ?? DEFAULT_PERSONA);
  return {
    ...entry,
    id: `${id}:${entry.id}`,
    chapterId: id,
    chapterTitle: context.t(titleKey, named),
  };
}

/** A chapter as a tutorial, for one that has it. */
export function lessonScript(
  chapter: AgentChapter,
  context: ScriptContext
): Pick<AgentScript, 'scenes' | 'after'> | undefined {
  const lesson = chapter.lesson?.(context);
  return (
    lesson && {
      scenes: lesson.scenes.map((entry) =>
        chapterScene(chapter, context, entry)
      ),
      after: lesson.after,
    }
  );
}

/**
 * The scenes of the tour, or of one chapter, each marked with its chapter so
 * the controls can show and choose it.
 */
export function tourScenes(
  context: ScriptContext,
  chapterId?: string
): AgentScene[] {
  // The whole tour leaves out chapters played on request only.
  const chapters = chaptersFor(context.touch).filter((chapter) =>
    chapterId === undefined
      ? chapter.inTour !== false
      : chapter.id === chapterId
  );

  const named = personaParams(context.persona ?? DEFAULT_PERSONA);
  return chapters.flatMap((chapter, index) => {
    const title = context.t(chapter.titleKey, named);
    const scenes = chapter
      .build(context)
      .map((entry) => chapterScene(chapter, context, entry));
    if (chapter.ownCards) return scenes;
    const next = chapters[index + 1];

    // Each chapter opens with a card, and closes with one before the next.
    return withChapterCards(
      scenes,
      { title, summary: context.t(chapter.summaryKey, named) },
      {
        index: index + 1,
        count: chapters.length,
        next: next && context.t(next.titleKey, named),
      }
    );
  });
}
