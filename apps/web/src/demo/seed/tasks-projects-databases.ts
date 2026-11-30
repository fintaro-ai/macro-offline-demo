/**
 * Seeds the tasks, projects, properties, saved views, task templates and
 * activity of Alpenblick Software GmbH (and, through its modules, the
 * databases, forms, pull requests and imports). Module data lives in
 * `seed/tasks-projects-databases/`.
 */
import { PROPERTY_OPTION_IDS } from '@property/constants';
import { type ActivityAction, activityRow } from '../handlers/tasks-projects-databases/activity';
import type { InitiativeRow } from '../handlers/tasks-projects-databases/initiatives-model';
import { SYS, TPD, TPD_KV, dayAt } from '../handlers/tasks-projects-databases/model';
import {
  type DefinitionRow,
  type OptionRow,
  type PropertyValue,
  type PropsRow,
  SYSTEM_DEFINITIONS,
  V,
  assignmentId,
} from '../handlers/tasks-projects-databases/properties';
import type { SavedViewRow } from '../handlers/tasks-projects-databases/saved-views';
import type { TaskRow } from '../handlers/tasks-projects-databases/tasks';
import { REQUIRED_TASK_PROPERTIES } from '../handlers/tasks-projects-databases/tasks';
import { hashString } from '../runtime/timing';
import { registerSeed, type DemoSeedContext } from './registry';
import { seedDatabases } from './tasks-projects-databases/databases';
import { seedExtras } from './tasks-projects-databases/extras';
import {
  LABELS,
  PERSONAL_LABELS,
  PROJECTS,
  type PriorityCode,
  type StatusCode,
  TASKS,
} from './tasks-projects-databases/work';
import { DEMO_PEOPLE, type DemoText } from './world';
import type { DemoWorld } from '../store/types';

/** Bump when the seed's output changes. */
const SEED_VERSION = 1;

const STATUS: Record<StatusCode, string> = {
  b: PROPERTY_OPTION_IDS.STATUS.NOT_STARTED,
  p: PROPERTY_OPTION_IDS.STATUS.IN_PROGRESS,
  r: PROPERTY_OPTION_IDS.STATUS.IN_REVIEW,
  d: PROPERTY_OPTION_IDS.STATUS.COMPLETED,
  x: PROPERTY_OPTION_IDS.STATUS.CANCELED,
};

const PRIORITY: Record<Exclude<PriorityCode, ''>, string> = {
  u: PROPERTY_OPTION_IDS.PRIORITY.URGENT,
  h: PROPERTY_OPTION_IDS.PRIORITY.HIGH,
  m: PROPERTY_OPTION_IDS.PRIORITY.MEDIUM,
  l: PROPERTY_OPTION_IDS.PRIORITY.LOW,
};

const EFFORT = {
  S: '00000001-0000-0000-0008-000000000001',
  M: '00000001-0000-0000-0008-000000000002',
  L: '00000001-0000-0000-0008-000000000003',
};

export function personId(key: string): string {
  const person = DEMO_PEOPLE.find((candidate) => candidate.key === key);
  if (!person) throw new Error(`[demo] tasks seed: unknown person ${key}`);
  return person.userId;
}

export const taskId = (ctx: DemoSeedContext, key: string) => ctx.ids.uuid(`tpd:task:${key}`);
export const projectId = (ctx: DemoSeedContext, key: string) => ctx.ids.uuid(`tpd:project:${key}`);
export const labelId = (ctx: DemoSeedContext, key: string) => ctx.ids.uuid(`tpd:label:${key}`);
export const companyId = (ctx: DemoSeedContext, key: string) => ctx.ids.uuid(`company:${key}`);

export function teamTagSetId(ctx: DemoSeedContext) {
  return ctx.ids.uuid(`tpd:tagset:TEAM:${ctx.ids.uuid(`team:${ctx.team.key}`)}`);
}

export function personalTagSetId(ctx: DemoSeedContext) {
  return ctx.ids.uuid(`tpd:tagset:USER:${ctx.people[0]!.userId}`);
}

export const COST_CENTER_ID = '6c0ad1c4-3b7d-4a0e-9f7c-2f5d8e1a9b01';
export const BUDGET_ID = '6c0ad1c4-3b7d-4a0e-9f7c-2f5d8e1a9b02';

/** A tiny deterministic generator for spreading seeded events. */
export function seeded(key: string) {
  let state = hashString(key) || 1;
  return () => {
    state = Math.imul(state ^ (state >>> 15), 0x2c1b3c6d);
    state = Math.imul(state ^ (state >>> 12), 0x297a2d39);
    state ^= state >>> 15;
    return (state >>> 0) / 4294967296;
  };
}

type Tables = {
  definitions: Record<string, DefinitionRow>;
  options: Record<string, OptionRow>;
  props: Record<string, PropsRow>;
};

function put(
  tables: Tables,
  entityType: string,
  entityId: string,
  definitionId: string,
  value: PropertyValue | null
) {
  const row = (tables.props[entityId] ??= { id: entityId, entityType, values: {} });
  row.values[definitionId] = { aid: assignmentId(entityId, definitionId), value };
}

function seedCatalog(ctx: DemoSeedContext, tables: Tables) {
  const created = ctx.at({ days: -400 });
  SYSTEM_DEFINITIONS.forEach((definition) => {
    tables.definitions[definition.id] = {
      id: definition.id,
      scope: 'SYSTEM',
      principalId: null,
      displayName: ctx.text(definition.name),
      dataType: definition.dataType,
      isMultiSelect: definition.isMultiSelect,
      specificEntityType: definition.specificEntityType,
      isSystem: true,
      isMetadata: false,
      createdAt: created,
      updatedAt: created,
      appliesTo: definition.appliesTo,
    };
    definition.options?.forEach((option, displayOrder) => {
      tables.options[option.id] = {
        id: option.id,
        propertyDefinitionId: definition.id,
        displayOrder,
        value: { string: ctx.text(option) },
        color: null,
        createdAt: created,
        updatedAt: created,
      };
    });
  });

  const teamPrincipal = ctx.ids.uuid(`team:${ctx.team.key}`);
  const tagSets = [
    { id: teamTagSetId(ctx), scope: 'TEAM' as const, principal: teamPrincipal, labels: LABELS },
    { id: personalTagSetId(ctx), scope: 'USER' as const, principal: ctx.people[0]!.userId, labels: PERSONAL_LABELS },
  ];
  for (const set of tagSets) {
    tables.definitions[set.id] = {
      id: set.id,
      scope: set.scope,
      principalId: set.principal,
      displayName: ctx.text({ de: 'Labels', en: 'Tags' }),
      dataType: 'TAG',
      isMultiSelect: true,
      specificEntityType: null,
      isSystem: false,
      isMetadata: false,
      createdAt: ctx.at({ days: -300 }),
      updatedAt: ctx.at({ days: -20 }),
      tagScope: set.scope,
    };
    set.labels.forEach((label, displayOrder) => {
      const id = labelId(ctx, label.key);
      tables.options[id] = {
        id,
        propertyDefinitionId: set.id,
        displayOrder,
        value: { string: ctx.text(label.name) },
        color: label.color,
        createdAt: ctx.at({ days: -300 + displayOrder }),
        updatedAt: ctx.at({ days: -20 }),
      };
    });
  }

  // The team's own properties: cost center and budget on projects.
  const teamDefs: [string, DemoText, string][] = [
    [COST_CENTER_ID, { de: 'Kostenstelle', en: 'Cost center' }, 'SELECT_STRING'],
    [BUDGET_ID, { de: 'Budget (€)', en: 'Budget (€)' }, 'NUMBER'],
  ];
  for (const [id, name, dataType] of teamDefs) {
    tables.definitions[id] = {
      id,
      scope: 'TEAM',
      principalId: teamPrincipal,
      displayName: ctx.text(name),
      dataType,
      isMultiSelect: false,
      specificEntityType: null,
      isSystem: false,
      isMetadata: false,
      createdAt: ctx.at({ days: -200 }),
      updatedAt: ctx.at({ days: -200 }),
    };
  }
  const centers: DemoText[] = [
    { de: '100 Geschäftsführung', en: '100 Management' },
    { de: '200 Vertrieb', en: '200 Sales' },
    { de: '300 Produkt & Entwicklung', en: '300 Product & Engineering' },
    { de: '400 Marketing', en: '400 Marketing' },
    { de: '500 Finanzen', en: '500 Finance' },
  ];
  centers.forEach((center, displayOrder) => {
    const id = ctx.ids.uuid(`tpd:cost-center:${displayOrder}`);
    tables.options[id] = {
      id,
      propertyDefinitionId: COST_CENTER_ID,
      displayOrder,
      value: { string: ctx.text(center) },
      color: null,
      createdAt: ctx.at({ days: -200 }),
      updatedAt: ctx.at({ days: -200 }),
    };
  });
}

const PROJECT_CENTER: Record<string, number> = {
  r43: 2,
  exp27: 1,
  iso: 0,
  portal: 2,
  ja26: 4,
  kalt: 1,
  mkt: 3,
};
const PROJECT_BUDGET: Record<string, number> = {
  r43: 180_000,
  exp27: 240_000,
  iso: 65_000,
  portal: 120_000,
  ja26: 12_000,
  kalt: 18_000,
  mkt: 45_000,
};

function seedProjects(ctx: DemoSeedContext, tables: Tables) {
  const initiatives: Record<string, InitiativeRow> = {};
  for (const project of PROJECTS) {
    const id = projectId(ctx, project.key);
    initiatives[id] = {
      id,
      name: ctx.text(project.name),
      ownerId: personId(project.owner),
      memberIds: project.members.map(personId),
      createdAt: ctx.at({ days: project.created }),
      updatedAt: ctx.at({ days: project.status === 'd' ? -12 : -1, hours: -(hashString(project.key) % 20) }),
      viewedAt: ctx.at({ days: -(hashString(`${project.key}:viewed`) % 4), hours: -2 }),
      deletedAt: null,
      appearance: project.icon
        ? { icon: { kind: 'emoji', value: project.icon.emoji }, color: project.icon.color }
        : null,
      description: ctx.text(project.description),
      share: {
        linkShare: 'TEAM',
        linkShareAccessLevel: null,
        teamShareAccessLevel: 'EDIT',
        channelSharePermissions: [],
      },
    };
    put(tables, 'INITIATIVE', id, SYS.STATUS, V.select(STATUS[project.status]));
    put(tables, 'INITIATIVE', id, SYS.PRIORITY, project.priority ? V.select(PRIORITY[project.priority]) : null);
    put(tables, 'INITIATIVE', id, SYS.ASSIGNEES, V.refs('USER', ...project.lead.map(personId)));
    put(tables, 'INITIATIVE', id, SYS.START_DATE, V.date(dayAt(ctx.now, project.start)));
    put(tables, 'INITIATIVE', id, SYS.DUE_DATE, V.date(dayAt(ctx.now, project.due)));
    put(tables, 'INITIATIVE', id, COST_CENTER_ID, V.select(ctx.ids.uuid(`tpd:cost-center:${PROJECT_CENTER[project.key] ?? 0}`)));
    put(tables, 'INITIATIVE', id, BUDGET_ID, V.number(PROJECT_BUDGET[project.key] ?? 10_000));
  }
  return initiatives;
}

function seedTasks(ctx: DemoSeedContext, tables: Tables) {
  const tasks: Record<string, TaskRow> = {};
  const viewer = ctx.people[0]!.userId;
  const children = new Map<string, string[]>();
  const blocking = new Map<string, string[]>();
  for (const task of TASKS) {
    if (task.parent) children.set(task.parent, [...(children.get(task.parent) ?? []), task.key]);
    for (const blocker of task.dependsOn ?? []) {
      blocking.set(blocker, [...(blocking.get(blocker) ?? []), task.key]);
    }
  }

  TASKS.forEach((task, index) => {
    const id = taskId(ctx, task.key);
    const age = task.age ?? 3 + (hashString(task.key) % 18);
    const done = task.s === 'd' || task.s === 'x';
    const lastTouch = done ? Math.min(age - 1, Math.max(1, -(task.due ?? -2))) : hashString(`${task.key}:u`) % 4;
    const creator = personId(task.by ?? task.a[0] ?? 'lena');
    tasks[id] = {
      id,
      name: ctx.text(task.t),
      ownerId: creator,
      number: 101 + index,
      markdown: task.md ? ctx.text(task.md) : '',
      createdAt: ctx.at({ days: -age, hours: -(hashString(`${task.key}:c`) % 9) }),
      updatedAt: ctx.at({ days: -lastTouch, hours: -(hashString(`${task.key}:h`) % 10), minutes: -(hashString(task.key) % 50) }),
      viewedAt: task.a.includes('lena') || creator === viewer ? ctx.at({ days: -(hashString(`${task.key}:v`) % 5), hours: -1 }) : null,
      deletedAt: null,
      teamId: ctx.ids.uuid(`team:${ctx.team.key}`),
    };
    for (const definitionId of REQUIRED_TASK_PROPERTIES) put(tables, 'DOCUMENT', id, definitionId, null);
    put(tables, 'DOCUMENT', id, SYS.STATUS, V.select(STATUS[task.s]));
    if (task.p) put(tables, 'DOCUMENT', id, SYS.PRIORITY, V.select(PRIORITY[task.p]));
    if (task.a.length) put(tables, 'DOCUMENT', id, SYS.ASSIGNEES, V.refs('USER', ...task.a.map(personId)));
    if (task.due !== undefined) put(tables, 'DOCUMENT', id, SYS.DUE_DATE, V.date(dayAt(ctx.now, task.due)));
    if (task.start !== undefined) put(tables, 'DOCUMENT', id, SYS.START_DATE, V.date(dayAt(ctx.now, task.start)));
    if (task.project) put(tables, 'DOCUMENT', id, SYS.PROJECT, V.refs('INITIATIVE', projectId(ctx, task.project)));
    if (task.points) put(tables, 'DOCUMENT', id, SYS.STORY_POINTS, V.number(task.points));
    if (task.effort) put(tables, 'DOCUMENT', id, SYS.EFFORT, V.select(EFFORT[task.effort]));
    if (task.parent) put(tables, 'DOCUMENT', id, SYS.PARENT_TASK, V.refs('TASK', taskId(ctx, task.parent)));
    const subtasks = children.get(task.key);
    if (subtasks) put(tables, 'DOCUMENT', id, SYS.SUBTASKS, V.refs('TASK', ...subtasks.map((key) => taskId(ctx, key))));
    if (task.dependsOn?.length) put(tables, 'DOCUMENT', id, SYS.DEPENDS_ON, V.refs('TASK', ...task.dependsOn.map((key) => taskId(ctx, key))));
    const blocks = blocking.get(task.key);
    if (blocks) put(tables, 'DOCUMENT', id, SYS.BLOCKING, V.refs('TASK', ...blocks.map((key) => taskId(ctx, key))));
    if (task.companies?.length) {
      put(tables, 'DOCUMENT', id, SYS.COMPANIES, V.refs('COMPANY', ...task.companies.map((key) => companyId(ctx, key))));
    }
    if (task.tags?.length) {
      put(tables, 'DOCUMENT', id, teamTagSetId(ctx), V.select(...task.tags.map((key) => labelId(ctx, key))));
    }
  });
  // Lena's personal tags on a few of her tasks.
  const personal: [string, string[]][] = [
    ['investor', ['wichtig']],
    ['exp-donautal', ['wichtig']],
    ['partner-tag', ['recherche-wettbewerb', 'recherche-markt']],
    ['feldkirch', ['wichtig']],
  ];
  for (const [key, labels] of personal) {
    put(tables, 'DOCUMENT', taskId(ctx, key), personalTagSetId(ctx), V.select(...labels.map((label) => labelId(ctx, label))));
  }
  return tasks;
}

function seedSavedViews(ctx: DemoSeedContext): Record<string, SavedViewRow> {
  const viewer = ctx.people[0]!.userId;
  const open = [STATUS.b, STATUS.p, STATUS.r];
  const empty = { statusOptionIds: open, priorityOptionIds: [], assignees: [], creators: [], tags: [] };
  const views: Omit<SavedViewRow, 'createdAt' | 'updatedAt' | 'revision' | 'ownerId' | 'sharedTeamId' | 'appearance'>[] = [
    {
      id: ctx.ids.uuid('tpd:view:my-week'),
      name: ctx.text({ de: 'Meine Woche', en: 'My week' }),
      kind: 'tasks',
      config: { kind: 'tasks', version: 1, scope: 'my-tasks', filters: { ...empty, assignees: [{ type: 'viewer' }] }, dueDate: { type: 'next_7_days' }, layout: 'board', groupBy: 'status', sort: [{ id: 'due_date_earliest', reversed: false }] },
    },
    {
      id: ctx.ids.uuid('tpd:view:overdue'),
      name: ctx.text({ de: 'Überfällig (Team)', en: 'Overdue (team)' }),
      kind: 'tasks',
      config: { kind: 'tasks', version: 1, filters: empty, dueDate: { type: 'overdue' }, layout: 'list', groupBy: 'assignee', sort: [{ id: 'due_date_earliest', reversed: false }] },
    },
    {
      id: ctx.ids.uuid('tpd:view:bugs'),
      name: ctx.text({ de: 'Offene Bugs', en: 'Open bugs' }),
      kind: 'tasks',
      config: { kind: 'tasks', version: 1, filters: { ...empty, tags: [{ propertyDefinitionId: teamTagSetId(ctx), optionId: labelId(ctx, 'bug') }] }, layout: 'list', groupBy: 'priority', sort: [{ id: 'priority', reversed: false }] },
    },
    {
      id: ctx.ids.uuid('tpd:view:release-board'),
      name: ctx.text({ de: 'Release 4.3 – Board', en: 'Release 4.3 – board' }),
      kind: 'tasks',
      config: { kind: 'tasks', version: 1, filters: { ...empty, statusOptionIds: [], projectIds: [projectId(ctx, 'r43')] }, layout: 'board', groupBy: 'status', sort: [{ id: 'priority', reversed: false }] },
    },
    {
      id: ctx.ids.uuid('tpd:view:roadmap'),
      name: ctx.text({ de: 'Roadmap (Gantt)', en: 'Roadmap (Gantt)' }),
      kind: 'tasks',
      config: { kind: 'tasks', version: 1, filters: { ...empty, projectIds: [projectId(ctx, 'r43'), projectId(ctx, 'portal'), projectId(ctx, 'iso')] }, layout: 'gantt', groupBy: 'project', sort: [{ id: 'start_date_earliest', reversed: false }] },
    },
    {
      id: ctx.ids.uuid('tpd:view:my-projects'),
      name: ctx.text({ de: 'Meine aktiven Projekte', en: 'My active projects' }),
      kind: 'projects',
      config: { kind: 'projects', version: 1, scope: 'assigned-to-me', settings: { layout: 'list', status: '', priority: '', dueBefore: '', dueAfter: '', mine: true, sort: 'updated', groupBy: 'status' } },
    },
    {
      id: ctx.ids.uuid('tpd:view:project-timeline'),
      name: ctx.text({ de: 'Projekt-Zeitplan', en: 'Project timeline' }),
      kind: 'projects',
      config: { kind: 'projects', version: 1, scope: 'all', settings: { layout: 'gantt', status: '', priority: '', dueBefore: '', dueAfter: '', mine: false, sort: 'updated', groupBy: 'none' } },
    },
  ];
  return Object.fromEntries(
    views.map((view, index) => [
      view.id,
      {
        ...view,
        ownerId: viewer,
        sharedTeamId: index === 1 ? ctx.ids.uuid(`team:${ctx.team.key}`) : null,
        revision: 1,
        appearance: null,
        createdAt: ctx.at({ days: -30 + index }),
        updatedAt: ctx.at({ days: -10 + index }),
      },
    ])
  );
}

function seedTemplates(ctx: DemoSeedContext) {
  const teamId = ctx.ids.uuid(`team:${ctx.team.key}`);
  const viewer = ctx.people[0]!.userId;
  const rows = [
    {
      key: 'bug',
      name: { de: 'Bug-Report', en: 'Bug report' },
      team: true,
      title: { de: 'Bug: ', en: 'Bug: ' },
      md: { de: '## Beschreibung\n\n\n## Schritte zur Reproduktion\n\n1. \n2. \n\n## Erwartetes Verhalten\n\n\n## Umgebung\n\n- Version:\n- Browser/App:', en: '## Description\n\n\n## Steps to reproduce\n\n1. \n2. \n\n## Expected behavior\n\n\n## Environment\n\n- Version:\n- Browser/app:' },
      defaults: [
        { propertyId: SYS.PRIORITY, value: { type: 'select_option', option_id: PRIORITY.h } },
        { propertyId: teamTagSetId(ctx), value: { type: 'multi_select_option', option_ids: [labelId(ctx, 'bug')] } },
      ],
      propertyIds: [SYS.STATUS, SYS.PRIORITY, SYS.ASSIGNEES, SYS.DUE_DATE, teamTagSetId(ctx)],
    },
    {
      key: 'anfrage',
      name: { de: 'Kundenanfrage', en: 'Customer request' },
      team: true,
      title: { de: 'Anfrage: ', en: 'Request: ' },
      md: { de: '## Kunde\n\n\n## Anliegen\n\n\n## Vereinbarte Frist\n\n', en: '## Customer\n\n\n## Request\n\n\n## Agreed deadline\n\n' },
      defaults: [{ propertyId: teamTagSetId(ctx), value: { type: 'multi_select_option', option_ids: [labelId(ctx, 'kunde')] } }],
      propertyIds: [SYS.STATUS, SYS.PRIORITY, SYS.ASSIGNEES, SYS.DUE_DATE, SYS.COMPANIES, teamTagSetId(ctx)],
    },
    {
      key: 'onboarding',
      name: { de: 'Onboarding-Checkliste', en: 'Onboarding checklist' },
      team: false,
      title: { de: 'Onboarding ', en: 'Onboarding ' },
      md: { de: '- [ ] Laptop bestellen\n- [ ] Zugänge anlegen (Alpenblick Cloud, E-Mail)\n- [ ] Buddy zuteilen\n- [ ] Datenschutz-Schulung\n- [ ] Willkommens-Lunch', en: '- [ ] Order a laptop\n- [ ] Create accounts (Alpenblick Cloud, email)\n- [ ] Assign a buddy\n- [ ] Privacy training\n- [ ] Welcome lunch' },
      defaults: [],
      propertyIds: [SYS.STATUS, SYS.ASSIGNEES, SYS.DUE_DATE],
    },
  ];
  return Object.fromEntries(
    rows.map((row, index) => {
      const id = ctx.ids.uuid(`tpd:template:${row.key}`);
      return [
        id,
        {
          id,
          name: ctx.text(row.name),
          revision: 1,
          userId: row.team ? null : viewer,
          teamId: row.team ? teamId : null,
          creatorId: viewer,
          configuration: {
            propertyIds: row.propertyIds,
            defaults: row.defaults,
            descriptionMarkdown: ctx.text(row.md),
            title: ctx.text(row.title),
            shareWithTeam: true,
          },
          createdAt: ctx.at({ days: -60 + index }),
          updatedAt: ctx.at({ days: -20 + index }),
        },
      ];
    })
  );
}

function seedActivity(ctx: DemoSeedContext, world: DemoWorld) {
  const rows: Record<string, ReturnType<typeof activityRow>> = {};
  const add = (key: string, actorKeyOrId: string, entityType: string, entityId: string, action: ActivityAction, occurredAt: string) => {
    const id = ctx.ids.uuid(`tpd:activity:${key}`);
    rows[id] = activityRow({
      id,
      actorId: actorKeyOrId.startsWith('macro|') ? actorKeyOrId : personId(actorKeyOrId),
      entityType,
      entityId,
      action,
      occurredAt,
    });
  };
  const tasks = world.tables[TPD.tasks] as Record<string, TaskRow>;
  for (const task of TASKS) {
    const id = taskId(ctx, task.key);
    const row = tasks[id]!;
    const assignee = task.a[0] ?? 'lena';
    add(`${task.key}:created`, row.ownerId, 'DOCUMENT', id, { __typename: 'GraphqlActivityCreated', nothing: true }, row.createdAt);
    if (task.s !== 'b') {
      add(`${task.key}:started`, assignee, 'DOCUMENT', id, {
        __typename: 'GraphqlActivityPropertyChanged', property: SYS.STATUS,
        from: { type: 'SelectOption', value: [STATUS.b] }, to: { type: 'SelectOption', value: [STATUS.p] },
      }, new Date((Date.parse(row.createdAt) + Date.parse(row.updatedAt)) / 2).toISOString());
    }
    if (task.s === 'r' || task.s === 'd' || task.s === 'x') {
      add(`${task.key}:status`, assignee, 'DOCUMENT', id, {
        __typename: 'GraphqlActivityPropertyChanged', property: SYS.STATUS,
        from: { type: 'SelectOption', value: [STATUS.p] }, to: { type: 'SelectOption', value: [STATUS[task.s]] },
      }, row.updatedAt);
    }
    if (task.md) add(`${task.key}:edited`, row.ownerId, 'DOCUMENT', id, { __typename: 'GraphqlActivityEdited', nothing: true }, row.updatedAt);
  }
  for (const project of PROJECTS) {
    const id = projectId(ctx, project.key);
    add(`${project.key}:created`, project.owner, 'INITIATIVE', id, { __typename: 'GraphqlActivityCreated', nothing: true }, ctx.at({ days: project.created }));
    project.members.slice(1).forEach((member, index) => {
      add(`${project.key}:member:${member}`, project.owner, 'INITIATIVE', id, { __typename: 'GraphqlActivityParticipantAdded', participant: personId(member) }, ctx.at({ days: project.created + 1 + index, hours: 2 }));
    });
  }

  // A year of the viewer's and the team's work, so the overview's grid fills.
  const taskIds = Object.keys(tasks);
  const projectIds = PROJECTS.map((project) => projectId(ctx, project.key));
  const random = seeded(`tpd:activity:${ctx.locale}`);
  const actions: ActivityAction[] = [
    { __typename: 'GraphqlActivityEdited', nothing: true },
    { __typename: 'GraphqlActivityOpened', nothing: true },
    { __typename: 'GraphqlActivityEdited', nothing: true },
    { __typename: 'GraphqlActivityCreated', nothing: true },
  ];
  for (let index = 0; index < 360; index += 1) {
    const daysAgo = Math.floor(random() ** 1.6 * 360) + 1;
    const weekday = new Date(ctx.now.getTime() - daysAgo * 86_400_000).getDay();
    if ((weekday === 0 || weekday === 6) && random() < 0.8) continue;
    const actor = random() < 0.55 ? 'lena' : DEMO_PEOPLE[1 + Math.floor(random() * (DEMO_PEOPLE.length - 1))]!.key;
    const onProject = random() < 0.2;
    const entityId = onProject
      ? projectIds[Math.floor(random() * projectIds.length)]!
      : taskIds[Math.floor(random() * taskIds.length)]!;
    add(`history:${index}`, actor, onProject ? 'INITIATIVE' : 'DOCUMENT', entityId, actions[Math.floor(random() * actions.length)]!,
      ctx.at({ days: -daysAgo, hours: -Math.floor(random() * 9), minutes: -Math.floor(random() * 59) }));
  }
  return rows;
}

/** Favorites live in the Drive domain's table (`<user>|<TYPE>|<id>`). */
function seedFavorites(world: DemoWorld, ctx: DemoSeedContext) {
  const viewer = ctx.people[0]!.userId;
  const favorites = (world.tables.drive_favorites ??= {}) as Record<string, unknown>;
  const entries: [string, string][] = [
    ['INITIATIVE', projectId(ctx, 'iso')],
    ['INITIATIVE', projectId(ctx, 'r43')],
    ['INITIATIVE', projectId(ctx, 'exp27')],
    ['DOCUMENT', taskId(ctx, 'exp-donautal')],
    ['DOCUMENT', taskId(ctx, 'feldkirch')],
  ];
  entries.forEach(([type, id], index) => {
    const key = `${viewer}|${type}|${id}`;
    favorites[key] = {
      id: key,
      favoriteId: ctx.ids.uuid(`tpd:favorite:${id}`),
      userId: viewer,
      entityType: type,
      entityId: id,
      sortOrder: 100 + index,
      createdAt: ctx.at({ days: -20 + index }),
    };
  });
}

registerSeed(
  'tasks-projects-databases',
  (world, ctx) => {
    const tables: Tables = { definitions: {}, options: {}, props: {} };
    seedCatalog(ctx, tables);
    world.tables[TPD.initiatives] = seedProjects(ctx, tables);
    world.tables[TPD.tasks] = seedTasks(ctx, tables);
    world.tables[TPD.definitions] = tables.definitions;
    world.tables[TPD.options] = tables.options;
    world.tables[TPD.props] = tables.props;
    world.tables[TPD.savedViews] = seedSavedViews(ctx);
    world.tables[TPD.templates] = seedTemplates(ctx);
    world.kv[TPD_KV.taskCounter] = 100 + TASKS.length;
    world.kv[`${TPD_KV.savedViewOrder}:${ctx.people[0]!.userId}:tasks`] = [
      ctx.ids.uuid('tpd:view:my-week'),
      ctx.ids.uuid('tpd:view:overdue'),
      ctx.ids.uuid('tpd:view:bugs'),
      ctx.ids.uuid('tpd:view:release-board'),
      ctx.ids.uuid('tpd:view:roadmap'),
    ];
    seedFavorites(world, ctx);
    // Project descriptions are collab surfaces the documents domain serves.
    const surfaces = (world.tables.docs_surfaces ??= {}) as Record<string, unknown>;
    for (const project of PROJECTS) {
      const id = projectId(ctx, project.key);
      surfaces[id] = { id, parentEntityType: 'initiative', parentEntityId: id, initialMarkdown: ctx.text(project.description) };
    }
    seedDatabases(world, ctx);
    seedExtras(world, ctx);
    world.tables[TPD.activity] = {
      ...(world.tables[TPD.activity] ?? {}),
      ...seedActivity(ctx, world),
    };
  },
  { version: SEED_VERSION }
);
