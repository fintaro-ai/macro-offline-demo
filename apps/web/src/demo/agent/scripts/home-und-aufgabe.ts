/**
 * Chapter "Start und Aufgabe": from Home to Tasks, a new task with an
 * assignee and a due date, and the task in the list. The reference for
 * chapters that create data through the app's own forms.
 */
import { VIEW_SHELL_TOUR } from '@app/components/view-shell/tour';
import { HOME_TOUR } from '@app/features/home/tour';
import { formatLocale } from '@app/lib/i18n';
import { findDemoPerson } from '../../seed/world';
import { findDate } from '../core/dates';
import {
  type AgentChapter,
  type AgentScene,
  explainSteps,
  moveTo,
  navigate,
  type ScriptContext,
  say,
  scene,
  waitFor,
} from '../core/script';
import { byRole, byText, byTour } from '../core/target';
import { highlight, recap } from '../fx/steps';
import { openArea } from './areas';
import { replayOf } from './replay';
import { createTaskSteps, findTaskSteps } from './task-steps';

const ASSIGNEE_EMAIL = 'sophie.wagner@alpenblick.example';

/**
 * The number of urgent tasks in the list's group header, which went up by
 * one. The app does not translate the group's name.
 */
const URGENT_COUNT = byText(/^\d+$/, {
  within: byRole('button', /^urgent\s*\d+$/i, { within: byRole('grid') }),
});

/** The due day as the recap names it, in the interface language: "Fri", "Fr.", "ven.". */
function weekday(day: Date): string {
  return new Intl.DateTimeFormat(formatLocale(), { weekday: 'short' }).format(
    day
  );
}

function build(context: ScriptContext): AgentScene[] {
  const { t } = context;
  const title = context.text({
    de: 'Angebot Donautal nachfassen',
    en: 'Follow up on the Donautal offer',
  });
  const assignee = findDemoPerson(ASSIGNEE_EMAIL);
  const due = findDate('friday', context.now())?.date;
  const row = byText(title, { within: byRole('grid'), contains: true });
  // A replay shows the task of the earlier run instead of a second one. The
  // list tells: a task the visitor completed or deleted is created again.
  const replay = replayOf((screen) => Boolean(screen.find(row)));

  return [
    scene('home', t('demo.agentHomeSceneHome'), [
      navigate('/home'),
      say(t('demo.agentHomeWelcome')),
      moveTo(byTour(HOME_TOUR.list, VIEW_SHELL_TOUR.main)),
      say(t('demo.agentHomeInbox')),
    ]),
    scene('open-tasks', t('demo.agentHomeSceneTasks'), [
      navigate('/home'),
      say(t('demo.agentHomeOpenTasks')),
      ...openArea(context, 'tasks'),
      moveTo(byTour(VIEW_SHELL_TOUR.main)),
      say(t('demo.agentHomeTasksList')),
    ]),
    scene('create-task', t('demo.agentHomeSceneCreate'), [
      navigate('/tasks'),
      waitFor({ target: byRole('grid'), idle: true, label: 'the task list' }),
      replay.look,
      ...replay.first([
        say(t('demo.agentHomeCreate')),
        ...explainSteps(
          createTaskSteps(
            context,
            { title, urgent: true, assignee, due },
            {
              urgent: say(t('demo.agentHomeUrgent')),
              assignee: say(
                t('demo.agentHomeAssign', { name: assignee?.firstName ?? '' })
              ),
              due: say(t('demo.agentHomeDue')),
              create: say(t('demo.agentHomeSubmit')),
            }
          ),
          {
            'write the title': t('demo.agentCalloutTaskTitle'),
            'open due date': t('demo.agentCalloutTaskDue'),
            'create the task': t('demo.agentCalloutTaskCreate'),
          }
        ),
      ]),
      ...replay.again([
        moveTo(row, { label: 'point at the earlier task' }),
        say(t('demo.agentHomeCreateAgain')),
      ]),
    ]),
    scene('show-task', t('demo.agentHomeSceneShow'), [
      navigate('/tasks'),
      ...findTaskSteps(title),
      // The count of urgent tasks went up only when the task is new.
      ...replay.first([
        highlight(row, { gain: URGENT_COUNT }),
        recap(
          t('demo.agentHomeRecapTask', {
            name: assignee?.name ?? '',
            date: due ? weekday(due) : '',
          })
        ),
      ]),
      ...replay.again([
        highlight(row),
        recap(t('demo.agentReplayRecap', { item: title })),
      ]),
      say(t('demo.agentHomeDone')),
    ]),
  ];
}

export const HOME_AND_TASK_CHAPTER: AgentChapter = {
  id: 'home-und-aufgabe',
  titleKey: 'demo.agentChapterHomeTitle',
  summaryKey: 'demo.agentChapterHomeSummary',
  touch: true,
  names: ['start und aufgabe', 'home and task', 'aufgabe*', 'task*', 'start'],
  build,
};
