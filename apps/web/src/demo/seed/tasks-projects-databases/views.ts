/**
 * Saved views of Tasks and Projects: Kanban boards per project, by person
 * and by priority, a roadmap timeline and two project views. They are shared
 * with the team and listed in the sidebar in this order. The configurations
 * are the canonical form the app's own save path writes
 * (`decodeTaskSavedView`, `decodeProjectSavedView`), so each view opens
 * without issues.
 */
import { PROPERTY_OPTION_IDS } from '@property/constants';
import type { SavedViewRow } from '../../handlers/tasks-projects-databases/saved-views';
import { TPD, TPD_KV } from '../../handlers/tasks-projects-databases/model';
import type { DemoSeedContext } from '../registry';
import type { DemoWorld } from '../../store/types';
import type { DemoText } from '../world';

const STATUS = PROPERTY_OPTION_IDS.STATUS;
const PRIORITY = PROPERTY_OPTION_IDS.PRIORITY;

/** Not started, in progress and in review: the app's default status filter. */
const OPEN_STATUSES = [
  STATUS.NOT_STARTED,
  STATUS.IN_PROGRESS,
  STATUS.IN_REVIEW,
];

type TaskViewSeed = {
  key: string;
  name: DemoText;
  scope?: 'my-tasks';
  layout: 'list' | 'board' | 'gantt';
  groupBy: 'status' | 'priority' | 'assignee' | 'project';
  /** Status option ids; empty shows every status, completed and canceled too. */
  statuses: readonly string[];
  priorities?: readonly string[];
  /** Project keys from work.ts. */
  projects?: readonly string[];
  sort?: 'updated_at' | 'start_date_earliest';
};

type ProjectViewSeed = {
  key: string;
  name: DemoText;
  layout: 'list' | 'gantt';
  status: string;
  groupBy: 'none' | 'status' | 'priority' | 'assignee';
};

export const TASK_VIEWS: readonly TaskViewSeed[] = [
  {
    key: 'r43-kanban',
    name: { de: 'Release 4.3 – Kanban', en: 'Release 4.3 – Kanban' },
    layout: 'board',
    groupBy: 'status',
    statuses: [],
    projects: ['r43'],
  },
  {
    key: 'exp27-kanban',
    name: { de: 'Expansion DE – Kanban', en: 'Germany Expansion – Kanban' },
    layout: 'board',
    groupBy: 'status',
    statuses: [],
    projects: ['exp27'],
  },
  {
    key: 'iso-kanban',
    name: { de: 'ISO 27001 – Kanban', en: 'ISO 27001 – Kanban' },
    layout: 'board',
    groupBy: 'status',
    statuses: [],
    projects: ['iso'],
  },
  {
    key: 'portal-kanban',
    name: { de: 'Kundenportal – Kanban', en: 'Customer Portal – Kanban' },
    layout: 'board',
    groupBy: 'status',
    statuses: [],
    projects: ['portal'],
  },
  {
    key: 'all-projects-board',
    name: { de: 'Alle Projekte – Board', en: 'All projects – Board' },
    layout: 'board',
    groupBy: 'project',
    statuses: OPEN_STATUSES,
  },
  {
    key: 'team-board',
    name: { de: 'Team-Board', en: 'Team board' },
    layout: 'board',
    groupBy: 'assignee',
    statuses: OPEN_STATUSES,
  },
  {
    key: 'urgent',
    name: { de: 'Dringend', en: 'Urgent' },
    layout: 'board',
    groupBy: 'priority',
    statuses: OPEN_STATUSES,
    priorities: [PRIORITY.URGENT, PRIORITY.HIGH],
  },
  {
    key: 'my-kanban',
    name: { de: 'Meine Aufgaben – Kanban', en: 'My tasks – Kanban' },
    scope: 'my-tasks',
    layout: 'board',
    groupBy: 'status',
    statuses: [],
  },
  {
    key: 'roadmap',
    name: { de: 'Roadmap – Zeitplan', en: 'Roadmap – Timeline' },
    layout: 'gantt',
    groupBy: 'project',
    statuses: OPEN_STATUSES,
    sort: 'start_date_earliest',
  },
];

export const PROJECT_VIEWS: readonly ProjectViewSeed[] = [
  {
    key: 'project-timeline',
    name: { de: 'Projekt-Zeitplan', en: 'Project timeline' },
    layout: 'gantt',
    status: '',
    groupBy: 'status',
  },
  {
    key: 'active-projects',
    name: { de: 'Aktive Projekte', en: 'Active projects' },
    layout: 'list',
    status: STATUS.IN_PROGRESS,
    groupBy: 'priority',
  },
];

const sorted = (values: readonly string[]) =>
  [...new Set(values.map((value) => value.toLowerCase()))].sort();

/** The saved definition as `decodeTaskSavedView` returns it (canonical). */
export function taskViewConfig(
  view: TaskViewSeed,
  projectId: (key: string) => string
): Record<string, unknown> {
  const projectIds = sorted((view.projects ?? []).map(projectId));
  return {
    kind: 'tasks',
    version: 1,
    ...(view.scope && { scope: view.scope }),
    layout: view.layout,
    groupBy: view.groupBy,
    sort: [{ id: view.sort ?? 'updated_at', reversed: false }],
    filters: {
      statusOptionIds: sorted(view.statuses),
      priorityOptionIds: sorted(view.priorities ?? []),
      ...(projectIds.length && { projectIds }),
      assignees: [],
      creators: [],
      tags: [],
    },
  };
}

/** The saved definition as `decodeProjectSavedView` returns it. */
export function projectViewConfig(
  view: ProjectViewSeed
): Record<string, unknown> {
  return {
    kind: 'projects',
    version: 1,
    scope: 'all',
    settings: {
      layout: view.layout,
      status: view.status,
      priority: '',
      dueBefore: '',
      dueAfter: '',
      mine: false,
      sort: 'updated',
      groupBy: view.groupBy,
    },
  };
}

export function savedViewId(
  ctx: Pick<DemoSeedContext, 'ids'>,
  key: string
): string {
  return ctx.ids.uuid(`tpd:view:${key}`);
}

export function seedSavedViews(world: DemoWorld, ctx: DemoSeedContext): void {
  world.tables[TPD.savedViews] ??= {};
  const table = world.tables[TPD.savedViews];
  const viewer = ctx.people[0]!.userId;
  const teamId = ctx.ids.uuid(`team:${ctx.team.key}`);
  const projectId = (key: string) => ctx.ids.uuid(`tpd:project:${key}`);
  for (const [kind, views] of [
    [
      'tasks',
      TASK_VIEWS.map((view) => ({
        view,
        config: taskViewConfig(view, projectId),
      })),
    ],
    [
      'projects',
      PROJECT_VIEWS.map((view) => ({ view, config: projectViewConfig(view) })),
    ],
  ] as const) {
    const ids: string[] = [];
    for (const [index, { view, config }] of views.entries()) {
      const id = savedViewId(ctx, view.key);
      // Created a month ago, one minute apart: the order without a stored one.
      const createdAt = ctx.at({ days: -30, minutes: index });
      table[id] = {
        id,
        ownerId: viewer,
        name: ctx.text(view.name),
        kind,
        config,
        sharedTeamId: teamId,
        revision: 1,
        appearance: null,
        createdAt,
        updatedAt: createdAt,
      } satisfies SavedViewRow;
      ids.push(id);
    }
    world.kv[`${TPD_KV.savedViewOrder}:${viewer}:${kind}`] = ids;
  }
}
