/**
 * The tasks Lotse's pilot knows: scripted plans over the demo world, each a
 * short list of steps. A step names the Macro module whose window the pilot
 * works in (opened, snapped to a half on a wide desk), the text for while it
 * works and for what it found, and the figure of the world it reads. Pure
 * data and lookups; nothing here talks to a model or the network.
 */
import type { TranslationKey } from '@app/lib/i18n';
import type { PilotWorld } from './pilot-world';
import { holdsPattern, wordsOf } from './text';

export type PlanId = 'week' | 'inbox' | 'today';

/** Which figure of the world a step reads and reports. */
export type StepMetric = keyof PilotWorld | 'none';

export type PlanStep = {
  id: string;
  /** What the step does in the desk. */
  kind: 'open' | 'focus';
  /** The Macro module (its nav id) whose window the step works in. */
  module: string;
  /** The half the window takes on a wide desk. */
  zone?: 'left' | 'right';
  metric: StepMetric;
  /** While the step runs: "Reading the calendar". */
  workingKey: TranslationKey;
  /** Once it is done; `{{count}}` is the metric. */
  resultKey: TranslationKey;
};

export type Plan = {
  id: PlanId;
  titleKey: TranslationKey;
  /**
   * Patterns that name the plan (English and German, in `normalizeText`
   * form: lower case, umlauts written out). A word, a run of words, or a
   * word start ending in `*`; see `holdsPattern`.
   */
  keywords: readonly string[];
  /** Patterns that only point at it: two of them, or one with a keyword. */
  hints: readonly string[];
  steps: readonly PlanStep[];
};

export const PLANS: readonly Plan[] = [
  {
    id: 'week',
    titleKey: 'demoVariants.lotsePlanWeek',
    keywords: ['week', 'weeks', 'weekly', 'woche', 'woche*', 'wochen*'],
    hints: ['prepare', 'vorbereit*', 'plan', 'planen', 'ahead', 'kommende*'],
    steps: [
      {
        id: 'calendar',
        kind: 'open',
        module: 'calendar',
        zone: 'left',
        metric: 'eventsWeek',
        workingKey: 'demoVariants.lotseStepCalendar',
        resultKey: 'demoVariants.lotseResultEventsWeek',
      },
      {
        id: 'tasks',
        kind: 'open',
        module: 'tasks',
        zone: 'right',
        metric: 'openTasks',
        workingKey: 'demoVariants.lotseStepTasks',
        resultKey: 'demoVariants.lotseResultTasks',
      },
      {
        id: 'mail',
        kind: 'open',
        module: 'mail',
        metric: 'unreadMail',
        workingKey: 'demoVariants.lotseStepMail',
        resultKey: 'demoVariants.lotseResultMail',
      },
      {
        id: 'summary',
        kind: 'focus',
        module: 'calendar',
        metric: 'none',
        workingKey: 'demoVariants.lotseStepSummary',
        resultKey: 'demoVariants.lotseResultSummary',
      },
    ],
  },
  {
    id: 'inbox',
    titleKey: 'demoVariants.lotsePlanInbox',
    keywords: [
      'inbox',
      'inbox zero',
      'mail',
      'mails',
      'emails',
      'email',
      'posteingang*',
      'postfach*',
    ],
    hints: [
      'clear',
      'empty',
      'sort',
      'through',
      'leeren',
      'aufraeum*',
      'durchgehen',
    ],
    steps: [
      {
        id: 'mail',
        kind: 'open',
        module: 'mail',
        zone: 'left',
        metric: 'unreadMail',
        workingKey: 'demoVariants.lotseStepMail',
        resultKey: 'demoVariants.lotseResultMail',
      },
      {
        id: 'tasks',
        kind: 'open',
        module: 'tasks',
        zone: 'right',
        metric: 'openTasks',
        workingKey: 'demoVariants.lotseStepMatch',
        resultKey: 'demoVariants.lotseResultTasks',
      },
      {
        id: 'summary',
        kind: 'focus',
        module: 'mail',
        metric: 'none',
        workingKey: 'demoVariants.lotseStepSummary',
        resultKey: 'demoVariants.lotseResultSummary',
      },
    ],
  },
  {
    id: 'today',
    titleKey: 'demoVariants.lotsePlanToday',
    keywords: ['today', 'heute', 'tagesplan*', 'tagesuebersicht', 'daily'],
    hints: ['day', 'tag', 'plan', 'planen', 'agenda'],
    steps: [
      {
        id: 'calendar',
        kind: 'open',
        module: 'calendar',
        zone: 'left',
        metric: 'eventsToday',
        workingKey: 'demoVariants.lotseStepCalendar',
        resultKey: 'demoVariants.lotseResultEventsToday',
      },
      {
        id: 'tasks',
        kind: 'open',
        module: 'tasks',
        zone: 'right',
        metric: 'openTasks',
        workingKey: 'demoVariants.lotseStepTasks',
        resultKey: 'demoVariants.lotseResultTasks',
      },
      {
        id: 'summary',
        kind: 'focus',
        module: 'tasks',
        metric: 'none',
        workingKey: 'demoVariants.lotseStepSummary',
        resultKey: 'demoVariants.lotseResultSummary',
      },
    ],
  },
];

/** The plan `id`, if the pilot knows it. */
export function planOf(id: string): Plan | undefined {
  return PLANS.find((plan) => plan.id === id);
}

/** What a keyword and a hint weigh in `planForPrompt`. */
const KEYWORD_WEIGHT = 2;
const HINT_WEIGHT = 1;
/** A plan needs this much to be asked for: a keyword, or two hints. */
const MATCH_MIN = 2;

/** How much of `plan` the typed words ask for. */
export function scoreOf(plan: Plan, words: readonly string[]): number {
  const keywords = plan.keywords.filter((each) => holdsPattern(words, each));
  const hints = plan.hints.filter((each) => holdsPattern(words, each));
  return (
    (keywords.length > 0 ? KEYWORD_WEIGHT : 0) +
    Math.min(hints.length, 2) * HINT_WEIGHT
  );
}

/**
 * The plan a typed task asks for, whatever its case, umlauts or language
 * (`normalizeText`): the plan with the highest score, the first of them in
 * the order above on a tie; undefined when no plan reaches `MATCH_MIN`.
 * Words match as whole words (or a marked word start), so "monday" is not
 * "day" and "weekend" is not "week".
 */
export function planForPrompt(text: string): Plan | undefined {
  const words = wordsOf(text);
  if (words.length === 0) return undefined;
  let best: Plan | undefined;
  let bestScore = 0;
  for (const plan of PLANS) {
    const score = scoreOf(plan, words);
    if (score > bestScore) {
      best = plan;
      bestScore = score;
    }
  }
  return bestScore >= MATCH_MIN ? best : undefined;
}

/** The figure a step reports, from the world; 0 for a step with none. */
export function metricOf(step: PlanStep, world: PilotWorld): number {
  return step.metric === 'none' ? 0 : world[step.metric];
}
