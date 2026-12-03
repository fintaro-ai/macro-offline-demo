/**
 * Chapter "Routinen": the Routines page, a weekly routine created from a
 * template, one run of it and the run in its history. The pattern for
 * chapters that create something on a page of its own.
 */
import {
  type AgentChapter,
  type AgentScene,
  type AgentStep,
  type CallContext,
  click,
  moveTo,
  type ScriptContext,
  say,
  scene,
  waitFor,
} from '../core/script';
import { highlight, recap } from '../fx/steps';
import {
  createRoutineSteps,
  onRoutinePage,
  openRoutines,
  ROUTINE_TRIGGER,
  routineCard,
  runRoutineSteps,
} from './routine-steps';

/** The steps, left out while `condition` says no; their own conditions still hold. */
function onlyWhen(
  steps: AgentStep[],
  condition: (screen: CallContext) => boolean
): AgentStep[] {
  return steps.map((step) => ({
    ...step,
    when: (screen: CallContext) =>
      condition(screen) && (step.when?.(screen) ?? true),
  }));
}

function build(context: ScriptContext): AgentScene[] {
  const { t } = context;
  // The weekly template of the demo's catalogue, and the name the new routine gets.
  const template = context.text({
    de: 'Wochenbericht Vertrieb',
    en: 'Weekly sales report',
  });
  const name = context.text({
    de: 'Montagsbericht Vertrieb DACH',
    en: 'Monday sales report DACH',
  });
  const card = routineCard(context, name);
  // After "create" the new routine's page is on screen already.
  const elsewhere = (screen: CallContext) => !onRoutinePage(screen, name);

  return [
    scene('open', t('demo.agentRoutinesSceneOpen'), [
      say(t('demo.agentRoutinesIntro')),
      ...openRoutines(context),
      moveTo(routineCard(context, template)),
      say(t('demo.agentRoutinesList')),
    ]),
    scene('create', t('demo.agentRoutinesSceneCreate'), [
      ...openRoutines(context),
      ...createRoutineSteps(
        context,
        { template, name },
        {
          templates: say(t('demo.agentRoutinesTemplates')),
          trigger: moveTo(ROUTINE_TRIGGER),
          create: say(t('demo.agentRoutinesCreate')),
        }
      ),
      recap(t('demo.agentRoutinesRecapCreated', { name })),
    ]),
    scene('run', t('demo.agentRoutinesSceneRun'), [
      ...onlyWhen(
        [
          ...openRoutines(context),
          click(card, { label: 'open the new routine' }),
        ],
        elsewhere
      ),
      waitFor({ route: /^\/routines\/.+/, idle: true }),
      ...runRoutineSteps({ run: say(t('demo.agentRoutinesRun')) }),
      say(t('demo.agentRoutinesRuns')),
    ]),
    scene('list', t('demo.agentRoutinesSceneList'), [
      ...openRoutines(context),
      moveTo(card),
      highlight(card),
      recap(t('demo.agentRoutinesRecapRun')),
      say(t('demo.agentRoutinesDone')),
    ]),
  ];
}

export const ROUTINES_CHAPTER: AgentChapter = {
  id: 'routinen',
  titleKey: 'demo.agentChapterRoutinesTitle',
  summaryKey: 'demo.agentChapterRoutinesSummary',
  touch: false,
  names: ['routinen', 'routines', 'automatisierung*', 'automation*'],
  build,
};
