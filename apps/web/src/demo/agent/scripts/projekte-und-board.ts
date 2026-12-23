/**
 * Chapter "Projekte und Board": open the project Release 4.3, then read the
 * seeded saved views of Tasks: the project's Kanban board (one column per
 * status), where one card changes its status through the card's own status
 * control, the team board (one column per person), the roadmap timeline, and
 * the projects' own timeline. The status alternates between two values, so
 * the chapter changes something visible every time it runs.
 *
 * The views come from `seed/tasks-projects-databases/views.ts`; a run after a
 * visitor deleted or renamed one stops at the sidebar row it cannot find.
 */
import { TPD } from '../../handlers/tasks-projects-databases/model';
import type { TaskRow } from '../../handlers/tasks-projects-databases/tasks';
import {
  type AgentChapter,
  type AgentScene,
  type AgentStep,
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
import { byData, byRole, byText, type TargetSpec } from '../core/target';
import { addRecap } from '../fx/cues';
import { highlight } from '../fx/steps';
import { openArea } from './areas';
import { appears } from './soft-wait';

const MAIN = byData('view-shell-main');
const ASIDE = byData('view-shell-aside');
const PROJECT = /release 4\.3/i;

/** How often the status menu is opened, and how long it gets to show a status. */
const MENU_ATTEMPTS = 3;
const MENU_MS = 4000;

/** The two statuses the card switches between. */
type Status = 'progress' | 'review';

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** A saved view's row in the sidebar; shared views add ", shared with team". */
function savedView(name: string): TargetSpec {
  return byRole('button', new RegExp(`^${escapeRegExp(name)}`), {
    within: ASIDE,
  });
}

/** A board column's cards, named by the column's header ("In Arbeit 6"). */
function column(label: string): TargetSpec {
  return byRole('region', new RegExp(`^${escapeRegExp(label)}`), {
    within: MAIN,
  });
}

/** The task's id in the visitor's world, which its board card carries. */
function taskId(context: ScriptContext, title: string): string {
  return (
    context.store
      .table<TaskRow>(TPD.tasks)
      .list((row) => row.name === title && !row.deletedAt)[0]?.id ?? ''
  );
}

/** Opens a saved view of Tasks from the sidebar and waits for it. */
function openView(name: string, shows: TargetSpec): AgentStep[] {
  return [
    click(savedView(name), { label: `open the view ${name}` }),
    waitFor({ target: shows, idle: true }),
  ];
}

function build(context: ScriptContext): AgentScene[] {
  const { t } = context;
  const title = context.text({
    de: 'Performance: Einsatzplan lädt in unter 1 Sekunde',
    en: 'Performance: schedule loads in under 1 second',
  });
  const views = {
    kanban: context.text({
      de: 'Release 4.3 – Kanban',
      en: 'Release 4.3 – Kanban',
    }),
    team: context.text({ de: 'Team-Board', en: 'Team board' }),
    roadmap: context.text({
      de: 'Roadmap – Zeitplan',
      en: 'Roadmap – Timeline',
    }),
    projects: context.text({ de: 'Projekt-Zeitplan', en: 'Project timeline' }),
  };
  // The seed's status names, which head the board's columns.
  const status = {
    waiting: context.text({ de: 'Nicht begonnen', en: 'Not Started' }),
    progress: context.text({ de: 'In Arbeit', en: 'In Progress' }),
    review: context.text({ de: 'In Prüfung', en: 'In Review' }),
    done: context.text({ de: 'Erledigt', en: 'Completed' }),
  };
  const id = taskId(context, title);
  const card = byData('kanban-card', id, { within: MAIN });
  const cardIn = (where: Status) =>
    byData('kanban-card', id, { within: column(status[where]) });
  // The card's status control is the property pill named after the property.
  const pill = byRole('button', context.text({ de: 'Status', en: 'Status' }), {
    within: card,
  });
  const board = byRole('region', t('docEditor.board'), { within: MAIN });
  const bar = byData('gantt-bar', undefined, { within: MAIN });
  const openProject = [
    navigate('/tasks'),
    click(byRole('button', t('viewMenus.allProjects'), { within: ASIDE }), {
      label: 'open all projects',
    }),
    // The row's centre is no control; its name is.
    click(byText(PROJECT, { within: MAIN }), { label: 'open the project' }),
    waitFor({ route: /\/tasks\/projects\/[^/]+\/overview/, idle: true }),
  ];

  // The card moves on to the status it is not in; read when the step runs.
  let next: Status = 'review';
  const nextStatus = () => status[next];

  return [
    scene('open', t('demo.agentProjSceneOpen'), [
      say(t('demo.agentProjIntro')),
      ...openArea(context, 'tasks'),
      ...openProject,
      say(t('demo.agentProjOverview')),
      moveTo(byRole('textbox', /project description|projektbeschreibung/i)),
    ]),
    scene('kanban', t('demo.agentProjSceneBoard'), [
      navigate('/tasks'),
      ...openView(views.kanban, card),
      say(t('demo.agentProjKanban')),
      moveTo(column(status.waiting), { onFail: 'skip' }),
      moveTo(column(status.progress), { onFail: 'skip' }),
      moveTo(column(status.done), { onFail: 'skip' }),
      say(t('demo.agentProjColumns')),
      say(t('demo.agentProjBoardCard')),
      call(
        (screen) => {
          next = screen.find(cardIn('progress')) ? 'review' : 'progress';
        },
        { label: 'read the column of the card' }
      ),
      moveTo(card),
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
          // The board can redraw its cards under the open menu and close it.
          const item = () => byText(nextStatus(), { within: byRole('menu') });
          for (let attempt = 0; attempt < MENU_ATTEMPTS; attempt++) {
            if (!screen.find(byRole('menu'))) {
              await screen.perform(
                click(pill, { label: 'open the status of the card' })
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
        check: (screen) => Boolean(screen.find(cardIn(next))),
        message: 'the card in the column of its new status',
        retries: 3,
      }),
      highlight(() => cardIn(next)),
      call(
        () =>
          addRecap(
            t('demo.agentProjRecapStatus', { title, status: nextStatus() })
          ),
        { label: 'recap' }
      ),
      say(t('demo.agentProjCardMoved')),
    ]),
    scene('team', t('demo.agentProjSceneTeam'), [
      navigate('/tasks'),
      ...openView(views.team, board),
      say(t('demo.agentProjTeam')),
      moveTo(board, { onFail: 'skip' }),
    ]),
    scene('roadmap', t('demo.agentProjSceneRoadmap'), [
      navigate('/tasks'),
      ...openView(views.roadmap, bar),
      say(t('demo.agentProjRoadmap')),
      moveTo(bar, { onFail: 'skip' }),
    ]),
    scene('projects', t('demo.agentProjSceneProjects'), [
      navigate('/tasks'),
      ...openView(views.projects, bar),
      say(t('demo.agentProjProjects')),
      moveTo(byText(PROJECT, { within: MAIN }), { onFail: 'skip' }),
      say(t('demo.agentProjDone')),
    ]),
  ];
}

export const PROJECTS_CHAPTER: AgentChapter = {
  id: 'projekte-und-board',
  titleKey: 'demo.agentChapterProjTitle',
  summaryKey: 'demo.agentChapterProjSummary',
  touch: false,
  names: [
    'projekt*',
    'projects',
    'project',
    'board',
    'kanban',
    'roadmap',
    'zeitplan',
    'timeline',
    'release',
  ],
  build,
};
