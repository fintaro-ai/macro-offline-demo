/**
 * Projects (initiatives): the Projects collection, project pages with
 * progress, members and sharing. Counts follow the tasks whose Project
 * property names the initiative.
 */
import { teamOf } from '../auth/model';
import { DOCS_TABLES, mintDocumentToken } from '../documents-editors/model';
import { defineSharedRoutes } from '../../runtime/router';
import { status } from '../../runtime/reply';
import { registerResolvers } from '../../graphql/resolvers';
import type { DemoGraphqlContext } from '../../graphql/resolvers';
import { registerSoupEntity, type SoupEntity } from '../../graphql/soup/entities';
import type { DemoStore } from '../../store/store';
import { ids } from '../../store/ids';
import { entityActivity, recordActivity } from './activity';
import { formsTable } from './forms';
import {
  type InitiativeRow,
  initiativesTable,
} from './initiatives-model';
import { asArray, isFavorite, isRecord, OWNER, SYS } from './model';
import {
  dateOf,
  entityProperties,
  fromGraphqlInput,
  matchesPropertyLiteral,
  propertySortValue,
  putValue,
  referenceIds,
  removeAssignment,
  setValue,
  valueOf,
} from './properties';
import {
  COMPLETED,
  propertyGroupKeys,
  taskProjectId,
  tasksTable,
  taskStatus,
  toTaskEntity,
} from './tasks';
import { propertyDateGroupKey } from '@queries/soup/grouped/date-ranges';

export function projectTaskIds(store: DemoStore, initiativeId: string): string[] {
  return tasksTable(store)
    .list((task) => !task.deletedAt && taskProjectId(store, task.id) === initiativeId)
    .sort((a, b) => a.number - b.number)
    .map((task) => task.id);
}

export function descriptionAccess(store: DemoStore, project: InitiativeRow | undefined, viewer: string) {
  if (!project || project.deletedAt || !store.session.signedIn) return;
  if (project.ownerId === viewer) return 'owner';
  if (project.memberIds.includes(viewer)) return 'edit';
  const ownerTeam = teamOf(store, project.ownerId);
  const sharesTeam = ownerTeam && teamOf(store, viewer)?.id === ownerTeam.id;
  const level = (sharesTeam && project.share.teamShareAccessLevel)
    || (project.share.linkShare === 'PUBLIC' && project.share.linkShareAccessLevel);
  switch (level) {
    case 'OWNER': return 'owner';
    case 'EDIT': return 'edit';
    case 'COMMENT': return 'comment';
    case 'VIEW': case 'READ': return 'view';
  }
}

function descriptionSurfaces(store: DemoStore) {
  return store.table<{ id: string; initialMarkdown: string }>(DOCS_TABLES.surfaces);
}

defineSharedRoutes('dss', (r) => {
  r.post('/collab_surfaces/:id/token', (ctx) => {
    const id = ctx.params.id ?? '';
    const viewer = ctx.store.session.userId;
    if (!viewer) return status(401);
    // A form keeps its layout on a surface under the form's own id; every
    // member of the demo team may edit a form.
    if (formsTable(ctx.store).get(id)) {
      return { token: mintDocumentToken(id, viewer, 'edit', ctx.now()) };
    }
    const project = initiativesTable(ctx.store).get(id);
    const access = descriptionAccess(ctx.store, project, viewer);
    if (!access || !descriptionSurfaces(ctx.store).get(id)) return status(404);
    return { token: mintDocumentToken(id, viewer, access, ctx.now()) };
  });
}, OWNER);

function sharePermission(row: InitiativeRow) {
  return {
    __typename: 'InitiativeSharePermission',
    id: row.id,
    owner: row.ownerId,
    linkShare: row.share.linkShare,
    linkShareAccessLevel: row.share.linkShareAccessLevel,
    teamShareAccessLevel: row.share.teamShareAccessLevel,
    channelSharePermissions: row.share.channelSharePermissions.map((share) => ({
      __typename: 'InitiativeChannelShare',
      ...share,
    })),
  };
}

export function toInitiativeEntity(
  store: DemoStore,
  row: InitiativeRow,
  viewer: string
): SoupEntity {
  const taskIds = () => projectTaskIds(store, row.id);
  return {
    __typename: 'GraphqlSoupInitiative',
    id: row.id,
    entityType: 'INITIATIVE',
    name: row.name,
    displayName: row.name,
    ownerId: row.ownerId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    viewedAt: row.viewedAt,
    deletedAt: row.deletedAt,
    appearance: row.appearance ?? null,
    metadata: {
      ownerId: row.ownerId,
      ownerType: 'USER',
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      viewedAt: row.viewedAt,
      deletedAt: row.deletedAt,
    },
    descriptionDocumentId: null,
    properties: entityProperties(store, row.id),
    notifications: [],
    isFavorited:
      isFavorite(store, viewer, 'INITIATIVE', row.id) ||
      (row.favoritedBy?.includes(viewer) ?? false),
    viewerPermission: {
      __typename: 'GraphqlAccessLevelPermission',
      accessLevel: row.ownerId === viewer ? 'OWNER' : 'EDIT',
    },
    activity: (args: Record<string, unknown>, context: DemoGraphqlContext) =>
      entityActivity(context, row.id, args.limit),
    tasks: () =>
      taskIds().flatMap((id) => {
        const task = tasksTable(store).get(id);
        return task ? [toTaskEntity(store, task, viewer)] : [];
      }),
    memberIds: row.memberIds,
    taskIds,
    sharePermission: sharePermission(row),
    taskCount: () => taskIds().length,
    completedTaskCount: () =>
      taskIds().filter((id) => taskStatus(store, id) === COMPLETED).length,
    frecencyScore: null,
    cacheProjection: null,
  };
}

function initiativeEntities(context: DemoGraphqlContext): SoupEntity[] {
  return initiativesTable(context.store)
    .list()
    .map((row) => toInitiativeEntity(context.store, row, context.viewerId));
}

function visible(context: DemoGraphqlContext, initiativeId: unknown) {
  const row = initiativesTable(context.store).get(String(initiativeId));
  if (!row || row.deletedAt) return null;
  return toInitiativeEntity(context.store, row, context.viewerId);
}

function dueTime(store: DemoStore, id: string): number | undefined {
  const due = dateOf(valueOf(store, id, SYS.DUE_DATE));
  return due ? Date.parse(due) : undefined;
}

registerSoupEntity(
  'INITIATIVE',
  {
    filterKey: 'initiativeFilter',
    optIn: true,
    list: initiativeEntities,
    literals: {
      dueBefore: (entity, value, context) => {
        const due = dueTime(context.store, entity.id);
        return due !== undefined && due < Date.parse(String(value));
      },
      dueAfter: (entity, value, context) => {
        const due = dueTime(context.store, entity.id);
        return due !== undefined && due >= Date.parse(String(value));
      },
      property: (entity, value, context) =>
        matchesPropertyLiteral(context.store, entity.id, 'INITIATIVE', value),
    },
    sortValue: (entity, method, context, propertyDefinitionId) =>
      method === 'PROPERTY'
        ? propertySortValue(context.store, entity.id, propertyDefinitionId)
        : undefined,
    groupKeys: (entity, groupBy, context) =>
      propertyGroupKeys(
        context.store,
        entity.id,
        'INITIATIVE',
        groupBy as Record<string, unknown>,
        propertyDateGroupKey
      ),
  },
  { owner: OWNER }
);

type CreateInitiativeInput = {
  name: string;
  description?: string | null;
  memberIds?: string[] | null;
  shareWithTeam?: boolean | null;
  propertyValues?: { propertyDefinitionId: string; value: unknown }[] | null;
};

/** Creates a project; used by GraphQL and the import flows. */
export function createInitiative(
  store: DemoStore,
  viewer: string,
  input: CreateInitiativeInput,
  id = ids.fresh()
): InitiativeRow {
  const now = new Date().toISOString();
  const row: InitiativeRow = {
    id,
    name: input.name.trim() || 'Neues Projekt',
    ownerId: viewer,
    memberIds: [...new Set([viewer, ...asArray(input.memberIds)])],
    createdAt: now,
    updatedAt: now,
    viewedAt: now,
    deletedAt: null,
    description: input.description ?? '',
    share: {
      linkShare: input.shareWithTeam === false ? null : 'TEAM',
      linkShareAccessLevel: null,
      teamShareAccessLevel: input.shareWithTeam === false ? null : 'EDIT',
      channelSharePermissions: [],
    },
  };
  initiativesTable(store).insert(row);
  for (const definitionId of [SYS.ASSIGNEES, SYS.STATUS, SYS.PRIORITY, SYS.DUE_DATE]) {
    putValue(store, 'INITIATIVE', id, definitionId, null);
  }
  for (const entry of asArray(input.propertyValues)) {
    putValue(
      store,
      'INITIATIVE',
      id,
      entry.propertyDefinitionId,
      fromGraphqlInput(entry.value)
    );
  }
  recordActivity(store, {
    actorId: viewer,
    entityType: 'INITIATIVE',
    entityId: id,
    action: { __typename: 'GraphqlActivityCreated', nothing: true },
  });
  return row;
}

registerResolvers(
  {
    Query: {
      initiative: (_source, args, context) => visible(context, args.initiativeId),
      initiativeTasks: (_source, args, context) => initiativeTasks(context, args),
    },
    User: {
      visibleInitiative: (_source, args, context) =>
        visible(context, args.initiativeId),
      initiative: (_source, args, context) => visible(context, args.initiativeId),
      initiativeTasks: (_source, args, context) => initiativeTasks(context, args),
    },
    Mutation: {
      createInitiative: (_source, args, context) => {
        const row = createInitiative(
          context.store,
          context.viewerId,
          args.input as CreateInitiativeInput
        );
        return toInitiativeEntity(context.store, row, context.viewerId);
      },
      updateInitiative: (_source, args, context) => {
        const id = String(args.initiativeId);
        const table = initiativesTable(context.store);
        const row = table.get(id);
        if (!row) throw new Error('Initiative not found');
        const input = (args.input ?? {}) as Record<string, unknown>;
        const patch: Partial<InitiativeRow> = { updatedAt: new Date().toISOString() };
        if (typeof input.name === 'string' && input.name.trim()) {
          patch.name = input.name.trim();
        }
        if (Array.isArray(input.memberIds)) {
          const added = (input.memberIds as string[]).filter(
            (member) => !row.memberIds.includes(member)
          );
          patch.memberIds = [...new Set([row.ownerId, ...(input.memberIds as string[])])];
          for (const participant of added) {
            recordActivity(context.store, {
              actorId: context.viewerId,
              entityType: 'INITIATIVE',
              entityId: id,
              action: { __typename: 'GraphqlActivityParticipantAdded', participant },
            });
          }
        }
        if (isRecord(input.sharePermission)) {
          const share = input.sharePermission;
          let channels = [...row.share.channelSharePermissions];
          for (const entry of asArray(share.channelSharePermissions as Record<string, unknown>[])) {
            const channelId = String(entry.channelId);
            channels = channels.filter((channel) => channel.channelId !== channelId);
            if (entry.operation !== 'REMOVE') {
              channels.push({ channelId, accessLevel: String(entry.accessLevel ?? 'VIEW') });
            }
          }
          patch.share = {
            linkShare:
              'linkShare' in share
                ? ((share.linkShare as InitiativeRow['share']['linkShare']) ?? null)
                : row.share.linkShare,
            linkShareAccessLevel:
              'linkShareAccessLevel' in share
                ? ((share.linkShareAccessLevel as string | null) ?? null)
                : row.share.linkShareAccessLevel,
            teamShareAccessLevel:
              'teamShareAccessLevel' in share
                ? ((share.teamShareAccessLevel as string | null) ?? null)
                : row.share.teamShareAccessLevel,
            channelSharePermissions: channels,
          };
        }
        const next = table.update(id, patch)!;
        if (patch.name && patch.name !== row.name) {
          recordActivity(context.store, {
            actorId: context.viewerId,
            entityType: 'INITIATIVE',
            entityId: id,
            action: { __typename: 'GraphqlActivityEdited', nothing: true },
          });
        }
        return toInitiativeEntity(context.store, next, context.viewerId);
      },
      deleteInitiative: (_source, args, context) => {
        const id = String(args.initiativeId);
        const store = context.store;
        if (!initiativesTable(store).get(id)) return false;
        for (const taskId of projectTaskIds(store, id)) {
          setValue(store, 'DOCUMENT', taskId, SYS.PROJECT, null, context.viewerId);
        }
        initiativesTable(store).remove(id);
        removeAssignment(store, id, () => true);
        recordActivity(store, {
          actorId: context.viewerId,
          entityType: 'INITIATIVE',
          entityId: id,
          action: { __typename: 'GraphqlActivityDeleted', nothing: true },
        });
        return true;
      },
      ensureInitiativeDescriptionSurface: (_source, args, context) => {
        const id = String(args.initiativeId);
        const project = initiativesTable(context.store).get(id);
        if (!project || !descriptionAccess(context.store, project, context.viewerId)) {
          throw new Error('Initiative not found');
        }
        const surfaces = descriptionSurfaces(context.store);
        if (!surfaces.get(id)) {
          surfaces.insert({ id, initialMarkdown: project.description });
        }
        return id;
      },
    },
  },
  OWNER
);

function initiativeTasks(
  context: DemoGraphqlContext,
  args: Record<string, unknown>
) {
  const all = projectTaskIds(context.store, String(args.initiativeId));
  const input = isRecord(args.input) ? args.input : {};
  const offset = Number(input.cursor ?? 0) || 0;
  const limit = typeof input.limit === 'number' ? input.limit : 100;
  const next = offset + limit;
  return {
    taskIds: all.slice(offset, next),
    nextCursor: next < all.length ? String(next) : null,
    total: all.length,
  };
}

export { referenceIds };
