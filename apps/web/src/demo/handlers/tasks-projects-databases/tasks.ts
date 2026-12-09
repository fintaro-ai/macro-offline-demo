/**
 * Tasks: Markdown documents with `subType: task` and system properties.
 * Lists, board and Gantt read them through Soup (`DOCUMENT` entities owned
 * by this domain); the task detail opens them as documents (the documents
 * domain finds them through the Soup mapper).
 */
import { PROPERTY_OPTION_IDS } from '@property/constants';
import type { DemoGraphqlContext } from '../../graphql/resolvers';
import type { SoupEntity } from '../../graphql/soup/entities';
import type { DemoStore } from '../../store/store';
import { entityActivity } from './activity';
import { isFavorite, isRecord, SYS, TPD, TPD_KV, taskPrefix } from './model';
import {
  dateOf,
  entityProperties,
  matchesPropertyLiteral,
  propertySortValue,
  putValue,
  referenceIds,
  selectIds,
  valueOf,
} from './properties';

export type TaskRow = {
  id: string;
  name: string;
  ownerId: string;
  /** Team task number (`<prefix>-<number>`, the active pack's `taskPrefix`). */
  number: number;
  markdown: string;
  createdAt: string;
  updatedAt: string;
  viewedAt: string | null;
  deletedAt: string | null;
  teamId: string | null;
  appearance?: unknown;
  /** Users who marked the task a favorite. */
  favoritedBy?: string[];
  /** Notifications the viewer has not seen (unread dot). */
  unreadFor?: string[];
};

export function tasksTable(store: DemoStore) {
  return store.table<TaskRow>(TPD.tasks);
}

export const COMPLETED = PROPERTY_OPTION_IDS.STATUS.COMPLETED;
export const CANCELED = PROPERTY_OPTION_IDS.STATUS.CANCELED;

export function taskStatus(store: DemoStore, taskId: string): string | undefined {
  return selectIds(valueOf(store, taskId, SYS.STATUS))[0];
}

export function isTaskDone(store: DemoStore, taskId: string): boolean {
  const status = taskStatus(store, taskId);
  return status === COMPLETED || status === CANCELED;
}

export function taskProjectId(store: DemoStore, taskId: string): string | undefined {
  return referenceIds(valueOf(store, taskId, SYS.PROJECT))[0];
}

export function shortId(task: TaskRow): string {
  return `${taskPrefix()}-${task.number}`;
}

export function nextTaskNumber(store: DemoStore): number {
  const current =
    store.kv.get<number>(TPD_KV.taskCounter) ??
    Math.max(0, ...tasksTable(store).list().map((task) => task.number));
  const next = current + 1;
  store.kv.set(TPD_KV.taskCounter, next);
  return next;
}

/** Blockers that are not done yet, for `taskDependencies`. */
export function dependencyState(store: DemoStore, taskId: string) {
  const blockers = referenceIds(valueOf(store, taskId, SYS.DEPENDS_ON)).filter(
    (id) => tasksTable(store).get(id)
  );
  const open = blockers.filter((id) => !isTaskDone(store, id));
  return {
    __typename: 'GraphqlTaskDependencyState',
    id: taskId,
    isBlocked: open.length > 0,
    openBlockerIds: open,
    visibleBlockerIds: blockers,
    properties: entityProperties(store, taskId),
  };
}

export function toTaskEntity(
  store: DemoStore,
  task: TaskRow,
  viewer: string
): SoupEntity {
  const done = taskStatus(store, task.id) === COMPLETED;
  const ownerId = task.ownerId;
  return {
    __typename: 'GraphqlSoupDocument',
    id: task.id,
    entityType: 'DOCUMENT',
    name: task.name,
    displayName: task.name,
    ownerId,
    ownerType: 'USER',
    fileType: 'md',
    projectId: null,
    createdAt: task.createdAt,
    updatedAt: task.updatedAt,
    viewedAt: task.viewedAt,
    deletedAt: task.deletedAt,
    documentSubType: 'task',
    subType: { __typename: 'GraphqlTaskSubType', isCompleted: done },
    appearance: task.appearance ?? null,
    metadata: {
      ownerId,
      ownerType: 'USER',
      createdAt: task.createdAt,
      updatedAt: task.updatedAt,
      viewedAt: task.viewedAt,
      deletedAt: task.deletedAt,
    },
    isFavorited:
      isFavorite(store, viewer, 'DOCUMENT', task.id) ||
      (task.favoritedBy?.includes(viewer) ?? false),
    viewerPermission: {
      __typename: 'GraphqlAccessLevelPermission',
      accessLevel: ownerId === viewer ? 'OWNER' : 'EDIT',
    },
    properties: entityProperties(store, task.id),
    taskDependencies: () => dependencyState(store, task.id),
    dependentTasks: () =>
      referenceIds(valueOf(store, task.id, SYS.BLOCKING)).map((id) =>
        dependencyState(store, id)
      ),
    notifications: [],
    frecencyScore: null,
    cacheProjection: null,
    activity: (args: Record<string, unknown>, context: DemoGraphqlContext) =>
      entityActivity(context, task.id, args.limit),
    timeEntries: (args: Record<string, unknown>, context: DemoGraphqlContext) =>
      timeEntryPageHook(context, task.id, args),
  };
}

/** Set by the time-tracking module (`timeEntries` on task documents). */
let timeEntryPageHook: (
  context: DemoGraphqlContext,
  taskId: string,
  args: Record<string, unknown>
) => unknown = () => ({ items: [], nextCursor: null });

export function setTimeEntryPage(hook: typeof timeEntryPageHook) {
  timeEntryPageHook = hook;
}

export function taskEntities(context: DemoGraphqlContext): SoupEntity[] {
  return tasksTable(context.store)
    .list()
    .map((task) => toTaskEntity(context.store, task, context.viewerId));
}

function crmAssociated(store: DemoStore, taskId: string, value: unknown) {
  if (!isRecord(value)) return false;
  if (typeof value.company === 'string')
    return referenceIds(valueOf(store, taskId, SYS.COMPANIES)).includes(value.company);
  if (typeof value.contact === 'string')
    return referenceIds(valueOf(store, taskId, SYS.CONTACTS)).includes(value.contact);
  if (value.activity === true) {
    return (
      referenceIds(valueOf(store, taskId, SYS.COMPANIES)).length > 0 ||
      referenceIds(valueOf(store, taskId, SYS.CONTACTS)).length > 0
    );
  }
  return false;
}

export const TASK_LITERALS = {
  subType: (_entity: SoupEntity, value: unknown) => value === 'TASK',
  fileType: (_entity: SoupEntity, value: unknown) => value === 'md',
  importance: () => false,
  isEmailAttachment: (_entity: SoupEntity, value: unknown) => value === false,
  includeCbmAtmNc: () => true,
  fileAssoc: () => false,
  emailAttachmentParticipant: () => false,
  shareSource: () => true,
  crmAssociated: (entity: SoupEntity, value: unknown, context: DemoGraphqlContext) =>
    crmAssociated(context.store, entity.id, value),
  property: (entity: SoupEntity, value: unknown, context: DemoGraphqlContext) =>
    matchesPropertyLiteral(context.store, entity.id, 'TASK', value),
};

export function taskSortValue(
  entity: SoupEntity,
  method: string,
  context: DemoGraphqlContext,
  propertyDefinitionId: string | undefined
) {
  if (method !== 'PROPERTY') return undefined;
  return propertySortValue(context.store, entity.id, propertyDefinitionId);
}

/** Group keys for PROJECT and PROPERTY grouping of an entity with properties. */
export function propertyGroupKeys(
  store: DemoStore,
  entityId: string,
  kind: string,
  groupBy: Record<string, unknown>,
  dateGroupKey: (
    value: string | undefined,
    bucketing: { ranges: { key: string; start?: string | null; end?: string | null }[]; missingValueBucketKey: string }
  ) => string
): string[] {
  const definitionId =
    groupBy.field === 'PROJECT' ? SYS.PROJECT : String(groupBy.propertyDefinitionId ?? '');
  const bucketing = isRecord(groupBy.bucketing)
    ? (groupBy.bucketing as Parameters<typeof dateGroupKey>[1])
    : undefined;
  if (typeof groupBy.entityType === 'string' && groupBy.entityType !== kind) {
    return bucketing ? [] : [''];
  }
  const value = valueOf(store, entityId, definitionId);
  if (bucketing) return [dateGroupKey(dateOf(value) ?? undefined, bucketing)];
  if (!value) return [''];
  const keys =
    value.__typename === 'GraphqlSelectOptionPropertyValue'
      ? selectIds(value)
      : value.__typename === 'GraphqlEntityReferencePropertyValue'
        ? referenceIds(value)
        : value.__typename === 'GraphqlLinkPropertyValue'
          ? ((value.urls as string[]) ?? [])
          : [];
  return keys.length ? [...new Set(keys)] : [''];
}

/** The ten properties every task carries, unset ones as null. */
export const REQUIRED_TASK_PROPERTIES = [
  SYS.ASSIGNEES,
  SYS.STATUS,
  SYS.PRIORITY,
  SYS.DUE_DATE,
  SYS.PARENT_TASK,
  SYS.SUBTASKS,
  SYS.DEPENDS_ON,
  SYS.EFFORT,
  SYS.STORY_POINTS,
  SYS.RELEVANT_DOCUMENTS,
];

export function attachRequiredProperties(store: DemoStore, taskId: string) {
  for (const definitionId of REQUIRED_TASK_PROPERTIES) {
    if (valueOf(store, taskId, definitionId) === null) {
      const row = store.table<{ id: string; values: Record<string, unknown> }>(TPD.props).get(taskId);
      if (!row?.values[definitionId]) putValue(store, 'DOCUMENT', taskId, definitionId, null);
    }
  }
}
