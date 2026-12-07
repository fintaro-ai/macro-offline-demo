/** The autopilot tour's chapters, in tour order: one file per chapter. */
import { demoChapterOffered } from '../../settings/access';
import type { AgentChapter, AgentScene, ScriptContext } from '../core/script';
import { withChapterCards } from '../fx/steps';
import { AGENTS_CHAPTER } from './agenten';
import { NOTIFICATIONS_CHAPTER } from './benachrichtigungen';
import { BRANDING_CHAPTER } from './branding';
import { CRM_CHAPTER } from './crm';
import { DATABASES_CHAPTER } from './datenbanken';
import { TAILOR_CHAPTER } from './demo-anpassen';
import { DEMO_WORLD_CHAPTER } from './demo-welt';
import { DOCUMENTS_CHAPTER } from './dokumente';
import { MAIL_CHAPTER } from './e-mail';
import { SETTINGS_CHAPTER } from './einstellungen';
import { FINTARO_OFFER_CHAPTER } from './fintaro-angebot';
import { FINTARO_MAIL_CHAPTER } from './fintaro-postfach';
import { FINTARO_BOOKING_CHAPTER } from './fintaro-termin';
import { HOME_AND_TASK_CHAPTER } from './home-und-aufgabe';
import { CALENDAR_CHAPTER } from './kalender';
import { CHANNELS_CHAPTER } from './kanaele';
import { AI_CHAPTER } from './ki-assistent';
import { ONBOARDING_CHAPTER } from './onboarding';
import { PROJECTS_CHAPTER } from './projekte-und-board';
import { ROUTINES_CHAPTER } from './routinen';
import { SEARCH_CHAPTER } from './suche';
import { KEYBOARD_CHAPTER } from './tastatur';
import { TEAM_CHAPTER } from './team-und-freigaben';

export const AGENT_CHAPTERS: readonly AgentChapter[] = [
  HOME_AND_TASK_CHAPTER,
  DOCUMENTS_CHAPTER,
  PROJECTS_CHAPTER,
  CRM_CHAPTER,
  SEARCH_CHAPTER,
  KEYBOARD_CHAPTER,
  BRANDING_CHAPTER,
  AGENTS_CHAPTER,
  ROUTINES_CHAPTER,
  DATABASES_CHAPTER,
  TEAM_CHAPTER,
  NOTIFICATIONS_CHAPTER,
  DEMO_WORLD_CHAPTER,
  TAILOR_CHAPTER,
  SETTINGS_CHAPTER,
  ONBOARDING_CHAPTER,
  MAIL_CHAPTER,
  CHANNELS_CHAPTER,
  CALENDAR_CHAPTER,
  AI_CHAPTER,
  FINTARO_OFFER_CHAPTER,
  FINTARO_MAIL_CHAPTER,
  FINTARO_BOOKING_CHAPTER,
];

/** The chapters this layout can play. */
export function chaptersFor(touch: boolean): AgentChapter[] {
  // A chapter that shows a part the demo hides (../../settings) is not offered.
  return AGENT_CHAPTERS.filter(
    (chapter) => (chapter.touch || !touch) && demoChapterOffered(chapter.id)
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
  const chapters = chaptersFor(context.touch).filter(
    (chapter) => chapterId === undefined || chapter.id === chapterId
  );

  return chapters.flatMap((chapter, index) => {
    const title = context.t(chapter.titleKey);
    const scenes = chapter.build(context).map((entry) => ({
      ...entry,
      id: `${chapter.id}:${entry.id}`,
      chapterId: chapter.id,
      chapterTitle: title,
    }));
    const next = chapters[index + 1];

    // Each chapter opens with a card, and closes with one before the next.
    return withChapterCards(
      scenes,
      { title, summary: context.t(chapter.summaryKey) },
      {
        index: index + 1,
        count: chapters.length,
        next: next && context.t(next.titleKey),
      }
    );
  });
}
