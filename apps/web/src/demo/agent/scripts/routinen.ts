/**
 * Chapter "Routinen": the Routines page, a weekly routine created from a
 * template, one run of it and the run in its history. The pattern for
 * chapters that create something on a page of its own.
 */
import { routinesTable } from '../../handlers/ai-agents-routines-search/routines/routines';
import {
  type AgentChapter,
  type AgentScene,
  type CallContext,
  click,
  moveTo,
  type ScriptContext,
  say,
  scene,
  waitFor,
} from '../core/script';
import { highlight, recap } from '../fx/steps';
import { onlyWhen, replayOf } from './replay';
import {
  createRoutineSteps,
  onRoutinePage,
  openRoutines,
  ROUTINE_TRIGGER,
  routineCard,
  runRoutineSteps,
} from './routine-steps';

/** Whether a routine called `name` exists, whoever created it. */
export function routineExists(context: ScriptContext, name: string): boolean {
  return routinesTable(context.store)
    .list()
    .some((routine) => routine.name === name && !routine.deletedAt);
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
  // A replay opens the routine of the earlier run and runs that again.
  const replay = replayOf((screen) => routineExists(screen, name));

  return [
    scene('open', t('demo.agentRoutinesSceneOpen'), [
      say(t('demo.agentRoutinesIntro')),
      ...openRoutines(context),
      moveTo(routineCard(context, template)),
      say(t('demo.agentRoutinesList')),
    ]),
    scene('create', t('demo.agentRoutinesSceneCreate'), [
      ...openRoutines(context),
      replay.look,
      ...replay.first([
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
      ...replay.again([
        moveTo(card),
        say(t('demo.agentRoutinesAgain', { name })),
        recap(t('demo.agentReplayRecap', { item: name })),
      ]),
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
