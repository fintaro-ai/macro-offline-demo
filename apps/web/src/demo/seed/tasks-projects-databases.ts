import type { Entry } from '../handlers/tasks-projects-databases/time-entry';
import { PROPERTY_OPTION_IDS } from '@property/constants';
import type { InitiativeRow } from '../handlers/tasks-projects-databases/initiatives-model';
import {
  dayAt,
  SYS,
  TPD,
  TPD_KV,
  uid,
} from '../handlers/tasks-projects-databases/model';
import {
  assignmentId,
  SYSTEM_DEFINITIONS,
  V,
  type DefinitionRow,
  type OptionRow,
  type PropertyValue,
  type PropsRow,
} from '../handlers/tasks-projects-databases/properties';
import {
  REQUIRED_TASK_PROPERTIES,
  type TaskRow,
} from '../handlers/tasks-projects-databases/tasks';
import { kiraDay } from './kira-day';
import { registerSeed } from './registry';
import { seedDatabases } from './tasks-projects-databases/databases';
import {
  seedForms,
  seedImports,
  seedPullRequests,
} from './tasks-projects-databases/extras';
import { seedSavedViews } from './tasks-projects-databases/views';
import {
  LABELS,
  PERSONAL_LABELS,
  PROJECTS,
  TASKS,
  type StatusCode,
  type PriorityCode,
} from './tasks-projects-databases/work';

const STATUS = PROPERTY_OPTION_IDS.STATUS;
const PRIORITY = PROPERTY_OPTION_IDS.PRIORITY;
const statuses: Record<StatusCode, string> = {
  b: STATUS.NOT_STARTED,
  p: STATUS.IN_PROGRESS,
  r: STATUS.IN_REVIEW,
  d: STATUS.COMPLETED,
  x: STATUS.CANCELED,
};
const priorities: Record<Exclude<PriorityCode, ''>, string> = {
  u: PRIORITY.URGENT,
  h: PRIORITY.HIGH,
  m: PRIORITY.MEDIUM,
  l: PRIORITY.LOW,
};

const DEMO_TIME = [
  { task:'r43-offline', person:'lena', days:0, minutes:35, note:{de:'Abnahme des Offline-Modus vorbereitet',en:'Prepared offline-mode acceptance criteria'} },
  { task:'r43-sso', person:'lena', days:-2, minutes:45, note:{de:'Kundenanforderungen für SSO geprüft',en:'Reviewed customer SSO requirements'} },
  { task:'r43-sync', person:'david', days:0, minutes:90, note:{de:'Konfliktfälle getestet',en:'Tested edit conflicts'} },
  { task:'r43-offline-ui', person:'elif', days:-1, minutes:55, note:{de:'Sync-Status geprüft',en:'Reviewed sync status'} },
] as const;

registerSeed('tasks-projects-databases', (world, ctx) => {
  const definitions = (world.tables[TPD.definitions] ??= {});
  const options = (world.tables[TPD.options] ??= {});
  const assignments = (world.tables[TPD.props] ??= {});
  const projects = (world.tables[TPD.initiatives] ??= {});
  const tasks = (world.tables[TPD.tasks] ??= {});
  const now = ctx.now.toISOString();
  const teamId = ctx.ids.uuid(`team:${ctx.team.key}`);
  const projectId = (key: string) => ctx.ids.uuid(`tpd:project:${key}`);
  const taskId = (key: string) => ctx.ids.uuid(`tpd:task:${key}`);
  const tagId = (scope: string, key: string) =>
    ctx.ids.uuid(`tpd:tag:${scope}:${key}`);
  const tagSetId = (scope: string, principal: string) =>
    ctx.ids.uuid(`tpd:tagset:${scope}:${principal}`);
  const created = { createdAt: now, updatedAt: now };
  for (const def of SYSTEM_DEFINITIONS) {
    definitions[def.id] = {
      ...created,
      id: def.id,
      scope: 'SYSTEM',
      principalId: null,
      displayName: ctx.text(def.name),
      dataType: def.dataType,
      isMultiSelect: def.isMultiSelect,
      specificEntityType: def.specificEntityType,
      isSystem: true,
      isMetadata: false,
      appliesTo: def.appliesTo,
    } satisfies DefinitionRow;
    for (const [displayOrder, opt] of (def.options ?? []).entries()) {
      options[opt.id] = {
        ...created,
        id: opt.id,
        propertyDefinitionId: def.id,
        displayOrder,
        value: { string: ctx.text(opt) },
        color: opt.color ?? null,
      } satisfies OptionRow;
    }
  }
  for (const [scope, principalId, labels] of [
    ['TEAM', teamId, LABELS],
    ['USER', ctx.people[0]!.userId, PERSONAL_LABELS],
  ] as const) {
    const id = tagSetId(scope, principalId);
    definitions[id] = {
      ...created,
      id,
      scope,
      principalId,
      displayName: ctx.locale === 'de' ? 'Labels' : 'Tags',
      dataType: 'TAG',
      isMultiSelect: true,
      specificEntityType: null,
      isSystem: false,
      isMetadata: false,
      tagScope: scope,
    } satisfies DefinitionRow;
    for (const [displayOrder, label] of labels.entries()) {
      const optionId = tagId(scope, label.key);
      options[optionId] = {
        ...created,
        id: optionId,
        propertyDefinitionId: id,
        displayOrder,
        value: { string: ctx.text(label.name) },
        color: label.color,
      } satisfies OptionRow;
    }
  }

  function assign(
    id: string,
    entityType: string,
    values: Record<string, PropertyValue | null>
  ) {
    assignments[id] = {
      id,
      entityType,
      values: Object.fromEntries(
        Object.entries(values).map(([key, value]) => [
          key,
          { aid: assignmentId(id, key), value },
        ])
      ),
    } satisfies PropsRow;
  }
  for (const project of PROJECTS) {
    const id = projectId(project.key);
    projects[id] = {
      id,
      name: ctx.text(project.name),
      ownerId: uid(project.owner),
      memberIds: project.members.map(uid),
      createdAt: ctx.at({ days: project.created }),
      updatedAt: now,
      viewedAt: now,
      deletedAt: null,
      description: ctx.text(project.description),
      share: {
        linkShare: 'TEAM',
        linkShareAccessLevel: null,
        teamShareAccessLevel: 'EDIT',
        channelSharePermissions: [],
      },
      ...(project.icon && {
        appearance: {
          icon: { kind: 'emoji', value: project.icon.emoji },
          color: project.icon.color,
        },
      }),
    } satisfies InitiativeRow;
    assign(id, 'INITIATIVE', {
      [SYS.STATUS]: V.select(statuses[project.status]),
      [SYS.PRIORITY]: project.priority
        ? V.select(priorities[project.priority])
        : null,
      [SYS.ASSIGNEES]: V.refs('USER', ...project.lead.map(uid)),
      [SYS.START_DATE]: V.date(dayAt(ctx.now, project.start)),
      [SYS.DUE_DATE]: V.date(dayAt(ctx.now, project.due)),
    });
  }
  const effortOptions = SYSTEM_DEFINITIONS.find(
    (def) => def.id === SYS.EFFORT
  )!.options!;
  const sizes = { S: 0, M: 1, L: 2 };
  // Last, so every other task keeps its number.
  const seededTasks = [...TASKS, ...(kiraDay(ctx.pack)?.tasks ?? [])];
  for (const [index, task] of seededTasks.entries()) {
    const id = taskId(task.key);
    tasks[id] = {
      id,
      name: ctx.text(task.t),
      ownerId: uid(task.by ?? task.a[0] ?? ctx.people[0]!.key),
      number: index + 1,
      markdown: task.md ? ctx.text(task.md) : '',
      createdAt: ctx.at({ days: -(task.age ?? 1) }),
      updatedAt: now,
      viewedAt: now,
      deletedAt: null,
      teamId,
    } satisfies TaskRow;
    const values: Record<string, PropertyValue | null> = Object.fromEntries(
      REQUIRED_TASK_PROPERTIES.map((key) => [key, null])
    );
    values[SYS.STATUS] = V.select(statuses[task.s]);
    if (task.p) values[SYS.PRIORITY] = V.select(priorities[task.p]);
    if (task.a.length)
      values[SYS.ASSIGNEES] = V.refs('USER', ...task.a.map(uid));
    if (task.project)
      values[SYS.PROJECT] = V.refs('INITIATIVE', projectId(task.project));
    if (task.due !== undefined)
      values[SYS.DUE_DATE] = V.date(dayAt(ctx.now, task.due));
    if (task.start !== undefined)
      values[SYS.START_DATE] = V.date(dayAt(ctx.now, task.start));
    if (task.effort)
      values[SYS.EFFORT] = V.select(effortOptions[sizes[task.effort]]!.id);
    if (task.points !== undefined)
      values[SYS.STORY_POINTS] = V.number(task.points);
    if (task.tags?.length)
      values[tagSetId('TEAM', teamId)] = V.select(
        ...task.tags.map((key) => tagId('TEAM', key))
      );
    if (task.companies?.length)
      values[SYS.COMPANIES] = V.refs(
        'COMPANY',
        ...task.companies.map((key) => ctx.ids.uuid(`company:${key}`))
      );
    if (task.parent)
      values[SYS.PARENT_TASK] = V.refs('TASK', taskId(task.parent));
    if (task.dependsOn?.length)
      values[SYS.DEPENDS_ON] = V.refs('TASK', ...task.dependsOn.map(taskId));
    const children = seededTasks.filter((other) => other.parent === task.key);
    if (children.length)
      values[SYS.SUBTASKS] = V.refs(
        'TASK',
        ...children.map((other) => taskId(other.key))
      );
    const blocked = seededTasks.filter((other) =>
      other.dependsOn?.includes(task.key)
    );
    if (blocked.length)
      values[SYS.BLOCKING] = V.refs(
        'TASK',
        ...blocked.map((other) => taskId(other.key))
      );
    const work = DEMO_TIME.find(entry => entry.task === task.key);
    if (work) {
      const loggedAt = ctx.at({ days: work.days });
      const entryId = ctx.ids.uuid('time-entry:' + task.key);
      const table = (world.tables[TPD.timeEntries] ??= {});
      table[entryId] = {
        id: entryId, taskId: id, userId: uid(work.person), date: loggedAt.slice(0,10),
        minutes: work.minutes, note: ctx.text(work.note), source: 'MANUAL', startedAt: null,
        endedAt: null, createdAt: loggedAt, updatedAt: loggedAt,
      } satisfies Entry;
      values[SYS.TIME_LOGGED] = V.number(work.minutes);
    }
    assign(id, 'DOCUMENT', values);
  }
  world.kv[TPD_KV.taskCounter] = seededTasks.length;
  // Databases, pull requests for Reviews, forms and the import history. The
  // time entries above replace the older `seedTime`.
  seedDatabases(world, ctx);
  seedPullRequests(world, ctx);
  seedForms(world, ctx);
  seedImports(world, ctx);
  seedSavedViews(world, ctx);
  // 6: the Kira world's example day.
}, { version: 8 });
