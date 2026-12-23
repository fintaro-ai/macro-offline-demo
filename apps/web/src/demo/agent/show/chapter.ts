/** Registers a show with the live agent, to watch and to do yourself. */
import type { TranslationKey } from '@app/lib/i18n';
import { type AgentChapter, call } from '../core/script';
import { buildShow, type Show, type ShowAct } from './define';
import { createExample, type Example } from './practice/example';
import { buildLesson } from './practice/lesson';
import { offerLines } from './recording';
import { spokenLines } from './spoken-lines';

export type ShowChapter = AgentChapter & { show: Show };

export function isShowChapter(chapter: AgentChapter): chapter is ShowChapter {
  return 'show' in chapter;
}

/**
 * The chapter that plays a show: on its own, never within the tour, and not
 * on phones, whose screens have no room for a stage.
 */
export function showChapter(
  show: Show,
  about: {
    titleKey: TranslationKey;
    summaryKey: TranslationKey;
    names?: readonly string[];
    world?: string;
  }
): ShowChapter {
  // A show starts from the same data every time and leaves none behind, at
  // whichever act it begins. All of its runs share one example: whichever
  // changed the data, the end of any of them gives it back.
  let example: Example | undefined;
  return {
    ...about,
    show,
    id: show.id,
    touch: false,
    inTour: false,
    ownCards: true,
    build: (context) => {
      offerLines(() => spokenLines(context, show));
      example ??= createExample(context.store, show.fresh);
      const played = example;
      let begun = false;
      const begin = (act: ShowAct) =>
        call(
          async () => {
            await played.begin(() => act.lesson?.given(context));
            begun = true;
          },
          { label: 'the example begins', when: () => !begun }
        );
      return buildShow(context, show, begin).scenes;
    },
    after: async (context) => {
      try {
        await example?.leave();
      } finally {
        show.after?.(context);
      }
    },
    lesson: show.lesson && ((context) => buildLesson(context, show)),
  };
}
