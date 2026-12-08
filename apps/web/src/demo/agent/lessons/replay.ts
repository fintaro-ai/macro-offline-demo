/**
 * Turns a saved lesson into the script the agent plays: it says what it is
 * about to repeat, then repeats each step with its own cursor, narrating the
 * action in the persona's voice. Everything it says is translated.
 */
import {
  type AgentScript,
  personaLocale,
  type ScriptContext,
  say,
} from '../core/script';
import { DEFAULT_PERSONA, personaPhrase } from '../persona/persona';
import {
  describeStored,
  type Lesson,
  type LessonStep,
  lessonScenes,
} from './lesson';

function narrate(step: LessonStep, context: ScriptContext): string {
  const { t } = context;
  if (step.kind === 'click') {
    return t('demo.fintaroReplayClick', { name: describeStored(step.target) });
  }
  if (step.kind === 'type') {
    return t('demo.fintaroReplayType', { text: step.text.slice(0, 60) });
  }
  if (step.kind === 'press') {
    return t('demo.fintaroReplayPress', { key: step.key });
  }
  return t('demo.fintaroReplayGo');
}

export function lessonScript(
  lesson: Lesson,
  context: ScriptContext
): AgentScript {
  const { t } = context;
  const persona = context.persona ?? DEFAULT_PERSONA;
  const count = lesson.steps.length;

  return {
    id: `lesson:${lesson.id}`,
    title: t('demo.fintaroReplayTitle', { lesson: lesson.title }),
    scenes: lessonScenes(lesson, {
      sceneTitle: lesson.title,
      intro: [
        say(
          `${personaPhrase(persona, 'myTurn', personaLocale(context), t)} ${t('demo.fintaroReplayIntro', { lesson: lesson.title })}`
        ),
      ],
      steps: (index) => {
        const step = lesson.steps[index];
        // Navigations are silent: the click that caused them was narrated.
        return step && step.kind !== 'navigate'
          ? [say(narrate(step, context), { holdMs: 900 })]
          : [];
      },
      outro: [
        say(
          `${t('demo.fintaroReplayDone', { count })} ${personaPhrase(persona, 'done', personaLocale(context), t)}`
        ),
      ],
    }),
  };
}
