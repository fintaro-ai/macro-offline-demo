/**
 * Chapter "Projekte und Board": open the project Release 4.3, change the
 * status of one task in the list and watch it on the board. The status
 * alternates between two values, so the chapter changes something visible
 * every time it runs.
 */
import {
  type AgentChapter,
  type AgentScene,
  assert,
  call,
  click,
  moveTo,
  navigate,
  type ScriptContext,
  say,
  scene,
  waitFor,
} from '../core/script';
import { byData, byRole, byText, labelled } from '../core/target';
import { addRecap } from '../fx/cues';
import { highlight } from '../fx/steps';
import { openArea } from './areas';
import { appears } from './soft-wait';

const MAIN = byData('view-shell-main');
const ASIDE = byData('view-shell-aside');
const PROJECT = /release 4\.3/i;

/** The icons of the status pill: one per status the chapter switches between. */
const ICON = {
  progress: 'task-in-progress',
  review: 'task-in-review',
} as const;

/** How often the status menu is opened, and how long it gets to show a status. */
const MENU_ATTEMPTS = 3;
const MENU_MS = 4000;

/** The view buttons are labelled in English in every language. */
const LIST = byRole('button', /^(list|liste)$/i, { within: MAIN });
const BOARD = byRole('button', /^(board|tafel)$/i, { within: MAIN });

function build(context: ScriptContext): AgentScene[] {
  const { t } = context;
  const title = context.text({
    de: 'Performance: Einsatzplan lädt in unter 1 Sekunde',
    en: 'Performance: schedule loads in under 1 second',
  });
  const status = {
    progress: context.text({ de: 'In Arbeit', en: 'In Progress' }),
    review: context.text({ de: 'In Prüfung', en: 'In Review' }),
  };
  const row = byRole('row', title, { contains: true, within: MAIN });
  const pill = byRole(
    'button',
    labelled([t('common.changeStatus')], /^(status ändern|change status)$/i),
    { within: row }
  );
  const tasksTab = byRole('radio', /^(aufgaben|tasks)$/i);
  // A run stopped on the board leaves the project's tasks as a board.
  const toTasks = [
    click(tasksTab, { label: 'open the tasks of the project' }),
    waitFor({ route: /\/tasks\/projects\/[^/]+\/tasks/, idle: true }),
    waitFor({ target: LIST }),
    click(LIST, {
      label: 'show the list',
      when: (screen) => !screen.find(row),
    }),
    waitFor({ target: row }),
  ];
  const openProject = [
    navigate('/tasks'),
    click(byRole('button', t('viewMenus.allProjects'), { within: ASIDE }), {
      label: 'open all projects',
    }),
    // The row's centre is no control; its name is.
    click(byText(PROJECT, { within: MAIN }), { label: 'open the project' }),
    waitFor({ route: /\/tasks\/projects\/[^/]+\/overview/, idle: true }),
  ];

  // The task moves on to the status it is not in; read when the step runs.
  let next: keyof typeof status = 'review';
  const nextStatus = () => status[next];

  return [
    scene('open', t('demo.agentProjSceneOpen'), [
      say(t('demo.agentProjIntro')),
      ...openArea(context, 'tasks'),
      ...openProject,
      say(t('demo.agentProjOverview')),
      moveTo(byRole('textbox', /project description|projektbeschreibung/i)),
    ]),
    scene('status', t('demo.agentProjSceneStatus'), [
      ...openProject,
      ...toTasks,
      say(t('demo.agentProjTasks')),
      call(
        (screen) => {
          next = screen.find(
            byData('macro-icon', ICON.progress, { within: row })
          )
            ? 'review'
            : 'progress';
        },
        { label: 'read the status of the task' }
      ),
      moveTo(row),
      call(
        async (screen) => {
          await screen.perform(
            say(t('demo.agentProjStatus', { title, status: nextStatus() }))
          );
        },
        { label: 'say which status comes next', timeoutMs: 20_000 }
      ),
      call(
        async (screen) => {
          // The list can redraw its rows under the open menu and close it.
          const item = () => byText(nextStatus(), { within: byRole('menu') });
          for (let attempt = 0; attempt < MENU_ATTEMPTS; attempt++) {
            if (!screen.find(byRole('menu'))) {
              await screen.perform(
                click(pill, { label: 'open the status of the task' })
              );
            }
            if (await appears(screen, item, MENU_MS)) {
              await screen.perform(
                click(item, { label: 'pick the next status' })
              );
              return;
            }
          }
          throw new Error('the status menu did not show the next status');
        },
        { label: 'pick the next status', timeoutMs: 45_000, retries: 0 }
      ),
      waitFor({ gone: byRole('menu'), idle: true }),
      assert({
        check: (screen) =>
          Boolean(
            screen.find(byData('macro-icon', ICON[next], { within: row }))
          ),
        message: 'the task in its new status',
        retries: 3,
      }),
      highlight(row),
      call(
        () =>
          addRecap(
            t('demo.agentProjRecapStatus', { title, status: nextStatus() })
          ),
        { label: 'recap' }
      ),
      say(t('demo.agentProjStatusDone')),
    ]),
    scene('board', t('demo.agentProjSceneBoard'), [
      ...openProject,
      ...toTasks,
      say(t('demo.agentProjBoard')),
      click(BOARD, { label: 'show the board' }),
      waitFor({
        target: byRole('button', title, { contains: true, within: MAIN }),
      }),
      moveTo(byRole('button', title, { contains: true, within: MAIN })),
      say(t('demo.agentProjBoardCard')),
      click(LIST, { label: 'back to the list' }),
      say(t('demo.agentProjDone')),
    ]),
  ];
}

export const PROJECTS_CHAPTER: AgentChapter = {
  id: 'projekte-und-board',
  titleKey: 'demo.agentChapterProjTitle',
  summaryKey: 'demo.agentChapterProjSummary',
  touch: false,
  names: ['projekt*', 'projects', 'project', 'board', 'release'],
  build,
};
