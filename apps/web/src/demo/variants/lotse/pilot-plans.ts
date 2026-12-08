/**
 * The tasks Lotse's pilot knows: scripted plans over the demo world, each a
 * short list of steps. A step names the Macro module whose window the pilot
 * works in (opened, snapped to a half on a wide desk), the text for while it
 * works and for what it found, and the figure of the world it reads. Pure
 * data and lookups; nothing here talks to a model or the network.
 */
import type { TranslationKey } from '@app/lib/i18n';
import type { PilotWorld } from './pilot-world';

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
  /** Words (lower case, any language) that hand the plan over by prompt. */
  keywords: readonly string[];
  steps: readonly PlanStep[];
};

export const PLANS: readonly Plan[] = [
  {
    id: 'week',
    titleKey: 'demoVariants.lotsePlanWeek',
    keywords: ['week', 'woche', 'prepare', 'vorbereit'],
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
    keywords: ['inbox', 'mail', 'post', 'posteingang'],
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
    keywords: ['today', 'heute', 'day', 'tag'],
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

/**
 * The plan a typed task asks for: the first plan, in the order above, with
 * a keyword in the text; undefined when the pilot knows none of them.
 */
export function planForPrompt(text: string): Plan | undefined {
  const words = text.toLowerCase();
  return PLANS.find((plan) =>
    plan.keywords.some((keyword) => words.includes(keyword))
  );
}

/** The figure a step reports, from the world; 0 for a step with none. */
export function metricOf(step: PlanStep, world: PilotWorld): number {
  return step.metric === 'none' ? 0 : world[step.metric];
}
