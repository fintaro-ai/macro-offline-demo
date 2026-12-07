/**
 * GraphQL for the Drive: `user.folders`, `user.favorites`,
 * `user.shareProvenance`, favorites, the generic entity mutations (through
 * `entity-actions.ts`) and `isFavorited` on every Soup type.
 */
import {
  type DemoGraphqlContext,
  type DemoResolverMap,
  registerResolvers,
} from '../../graphql/resolvers';
import { findSoupEntity } from '../../graphql/soup/engine';
import type { SoupEntity } from '../../graphql/soup/entities';
import { registerFavoriteLookup } from '../../graphql/soup/literals';
import { recordDemoIssue } from '../../runtime/diagnostics';
import { ids } from '../../store/ids';
import {
  deleted,
  EntityActionError,
  type EntityActionHandlers,
  type EntityActionResult,
  entityActions,
  registerEntityActions,
  type SharePolicyInput,
  type SoupPatch,
  updated,
} from './entity-actions';
import {
  type AccessLevel,
  allDocuments,
  type DriveDocumentRow,
  type DriveFolderRow,
  type DriveSharePolicy,
  descendantFolders,
  documentEntity,
  documentsTable,
  favoritesTable,
  folderEntity,
  foldersTable,
  getDocument,
  NO_SHARING,
  patchDocument,
  type ShareRow,
  shareProvenanceOf,
  sharesTable,
  userKey,
} from './model';
import { OWNER, propertiesOf } from './soup';
import { notifyDriveChange } from './realtime';

type Ref = { type: string; id: string };

/** Registers each field on its own, so a field another domain resolves is skipped, not fatal. */
export function registerEach(map: DemoResolverMap): void {
  for (const [typeName, fields] of Object.entries(map)) {
    for (const [field, resolve] of Object.entries(fields)) {
      try {
        registerResolvers({ [typeName]: { [field]: resolve } }, OWNER);
      } catch (error) {
        console.warn(`[demo] ${OWNER}: ${typeName}.${field} is resolved elsewhere`, error);
      }
    }
  }
}

function nowIso(context: DemoGraphqlContext) {
  return context.now.toISOString();
}

function docEntity(context: DemoGraphqlContext, id: string) {
  const row = getDocument(context.store, id);
  return row
    ? documentEntity(context.store, row, context.viewerId, () =>
        propertiesOf(context.store, row.id)
      )
    : undefined;
}

function folderEntityOf(context: DemoGraphqlContext, id: string) {
  const folder = foldersTable(context.store).get(id);
  return folder ? folderEntity(context.store, folder, context.viewerId) : undefined;
}

function requireDocument(context: DemoGraphqlContext, id: string): DriveDocumentRow {
  const row = getDocument(context.store, id);
  if (!row) throw new EntityActionError('NOT_FOUND', 'Document not found');
  return row;
}

function requireFolder(context: DemoGraphqlContext, id: string): DriveFolderRow {
  const folder = foldersTable(context.store).get(id);
  if (!folder) throw new EntityActionError('NOT_FOUND', 'Folder not found');
  return folder;
}

function validTarget(context: DemoGraphqlContext, projectId: string | null) {
  if (projectId && !foldersTable(context.store).get(projectId)) {
    throw new EntityActionError('INVALID_INPUT', 'Target folder not found');
  }
}

// --- share policies -------------------------------------------------------------

const LEVELS: Record<string, AccessLevel> = {
  VIEW: 'view',
  COMMENT: 'comment',
  EDIT: 'edit',
  OWNER: 'owner',
  view: 'view',
  comment: 'comment',
  edit: 'edit',
  owner: 'owner',
};

function level(value: string | null | undefined): AccessLevel | null {
  return value ? (LEVELS[value] ?? null) : null;
}

/** Applies `EntitySharePolicyInput` (omitted fields stay, null clears). */
export function applySharePolicy(
  current: DriveSharePolicy | undefined,
  input: SharePolicyInput
): DriveSharePolicy {
  const next: DriveSharePolicy = {
    ...NO_SHARING,
    ...current,
    channels: [...(current?.channels ?? [])],
  };
  if (input.linkShare !== undefined) {
    next.linkShare = input.linkShare;
    if (input.linkShare === null) next.linkShareAccessLevel = null;
    else next.linkShareAccessLevel ??= 'view';
  }
  if (input.linkShareAccessLevel !== undefined) {
    next.linkShareAccessLevel = next.linkShare
      ? (level(input.linkShareAccessLevel) ?? 'view')
      : null;
  }
  if (input.teamShareAccessLevel !== undefined) {
    next.teamShareAccessLevel = level(input.teamShareAccessLevel);
  }
  for (const change of input.channelSharePermissions ?? []) {
    const index = next.channels.findIndex(
      (channel) => channel.channelId === change.channelId
    );
    if (change.operation === 'REMOVE') {
      if (index !== -1) next.channels.splice(index, 1);
      continue;
    }
    const entry = {
      channelId: change.channelId,
      channelName: index !== -1 ? next.channels[index]!.channelName : null,
      accessLevel: level(change.accessLevel) ?? 'view',
    };
    if (index === -1) next.channels.push(entry);
    else next.channels[index] = entry;
  }
  return next;
}

// --- document and folder actions -------------------------------------------------

function copyName(context: DemoGraphqlContext, name: string) {
  return context.locale === 'de' ? `Kopie von ${name}` : `Copy of ${name}`;
}

const DOCUMENT_ACTIONS: EntityActionHandlers = {
  rename(id, name, context) {
    requireDocument(context, id);
    patchDocument(context.store, id, { name, updatedAt: nowIso(context) });
    return docEntity(context, id);
  },
  move(id, projectId, context) {
    requireDocument(context, id);
    validTarget(context, projectId);
    patchDocument(context.store, id, { projectId, updatedAt: nowIso(context) });
    return docEntity(context, id);
  },
  trash(id, context) {
    const row = requireDocument(context, id);
    patchDocument(context.store, id, { deletedAt: nowIso(context) });
    return [deleted({ __typename: 'GraphqlSoupDocument', id: row.id })];
  },
  restore(id, context) {
    const row = requireDocument(context, id);
    // A document whose folder is still in the trash comes back at the root.
    const folder = row.projectId
      ? foldersTable(context.store).get(row.projectId)
      : undefined;
    patchDocument(context.store, id, {
      deletedAt: null,
      ...(folder?.deletedAt ? { projectId: null } : {}),
    });
    return docEntity(context, id);
  },
  deletePermanently(id, context) {
    requireDocument(context, id);
    documentsTable(context.store).remove(id);
    return [deleted({ __typename: 'GraphqlSoupDocument', id })];
  },
  duplicate(id, name, context) {
    const row = requireDocument(context, id);
    const raw = documentsTable(context.store).get(id)!;
    const copyId = ids.fresh();
    const now = nowIso(context);
    const copyNameValue = name?.trim() || copyName(context, row.name);
    documentsTable(context.store).insert({
      ...raw,
      id: copyId,
      name: copyNameValue,
      documentName: copyNameValue,
      ownerId: context.viewerId,
      owner: context.viewerId,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      directAccess: [],
      lastEditorId: context.viewerId,
      // The copy shows the original's content (documents domain).
      copiedFrom: (raw as { copiedFrom?: string }).copiedFrom ?? id,
    } as DriveDocumentRow);
    const copy = docEntity(context, copyId);
    return copy ? [updated(copy)] : null;
  },
  setSharePolicy(id, policy, context) {
    const row = requireDocument(context, id);
    if (row.ownerId !== context.viewerId && policy.teamShareAccessLevel !== undefined) {
      throw new EntityActionError('FORBIDDEN', 'Only the owner can change team sharing');
    }
    patchDocument(context.store, id, { share: applySharePolicy(row.share, policy) });
    return docEntity(context, id);
  },
};

function folderTree(context: DemoGraphqlContext, id: string) {
  const folders = [requireFolder(context, id), ...descendantFolders(context.store, id)];
  const folderIds = new Set(folders.map((folder) => folder.id));
  const documents = allDocuments(context.store).filter(
    (row) => row.projectId && folderIds.has(row.projectId)
  );
  return { folders, documents };
}

const FOLDER_ACTIONS: EntityActionHandlers = {
  rename(id, name, context) {
    requireFolder(context, id);
    foldersTable(context.store).update(id, { name, updatedAt: nowIso(context) });
    return folderEntityOf(context, id);
  },
  move(id, projectId, context) {
    requireFolder(context, id);
    validTarget(context, projectId);
    if (projectId === id || descendantFolders(context.store, id).some((f) => f.id === projectId)) {
      throw new EntityActionError('INVALID_INPUT', 'A folder cannot move into itself');
    }
    foldersTable(context.store).update(id, { parentId: projectId, updatedAt: nowIso(context) });
    return folderEntityOf(context, id);
  },
  trash(id, context) {
    const { folders, documents } = folderTree(context, id);
    const now = nowIso(context);
    const effects: SoupPatch[] = [];
    for (const folder of folders) {
      if (!folder.deletedAt) foldersTable(context.store).update(folder.id, { deletedAt: now });
      effects.push(deleted({ __typename: 'GraphqlSoupProject', id: folder.id }));
    }
    for (const row of documents) {
      if (!row.deletedAt) patchDocument(context.store, row.id, { deletedAt: now });
      effects.push(deleted({ __typename: 'GraphqlSoupDocument', id: row.id }));
    }
    return effects;
  },
  restore(id, context) {
    const root = requireFolder(context, id);
    const { folders, documents } = folderTree(context, id);
    const trashedAt = root.deletedAt;
    const parent = root.parentId ? foldersTable(context.store).get(root.parentId) : undefined;
    // Restore what was trashed with the folder, not what was trashed before.
    for (const folder of folders) {
      if (folder.deletedAt && (!trashedAt || folder.deletedAt >= trashedAt || folder.id === id)) {
        foldersTable(context.store).update(folder.id, {
          deletedAt: null,
          ...(folder.id === id && parent?.deletedAt ? { parentId: null } : {}),
        });
      }
    }
    for (const row of documents) {
      if (row.deletedAt && (!trashedAt || row.deletedAt >= trashedAt)) {
        patchDocument(context.store, row.id, { deletedAt: null });
      }
    }
    const effects: SoupPatch[] = [];
    for (const folder of folders) {
      const entity = folderEntityOf(context, folder.id);
      if (entity) effects.push(updated(entity));
    }
    for (const row of documents) {
      const entity = docEntity(context, row.id);
      if (entity) effects.push(updated(entity));
    }
    return effects;
  },
  deletePermanently(id, context) {
    const { folders, documents } = folderTree(context, id);
    const effects: SoupPatch[] = [];
    for (const row of documents) {
      documentsTable(context.store).remove(row.id);
      effects.push(deleted({ __typename: 'GraphqlSoupDocument', id: row.id }));
    }
    for (const folder of folders) {
      foldersTable(context.store).remove(folder.id);
      effects.push(deleted({ __typename: 'GraphqlSoupProject', id: folder.id }));
    }
    return effects;
  },
  duplicate(id, name, context) {
    const source = requireFolder(context, id);
    const now = nowIso(context);
    const copyId = ids.fresh();
    foldersTable(context.store).insert({
      ...source,
      id: copyId,
      name: name?.trim() || copyName(context, source.name),
      ownerId: context.viewerId,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      directAccess: [],
    });
    // Copies the folder's own files (not sub-folders), as Drive does.
    const effects: SoupPatch[] = [];
    for (const row of allDocuments(context.store)) {
      if (row.projectId !== id || row.deletedAt) continue;
      const raw = documentsTable(context.store).get(row.id)!;
      const copy = ids.fresh();
      documentsTable(context.store).insert({
        ...raw,
        id: copy,
        projectId: copyId,
        ownerId: context.viewerId,
        owner: context.viewerId,
        createdAt: now,
        updatedAt: now,
        copiedFrom: (raw as { copiedFrom?: string }).copiedFrom ?? row.id,
      } as DriveDocumentRow);
      const entity = docEntity(context, copy);
      if (entity) effects.push(updated(entity));
    }
    const folder = folderEntityOf(context, copyId);
    return folder ? [updated(folder), ...effects] : null;
  },
  setSharePolicy(id, policy, context) {
    const folder = requireFolder(context, id);
    foldersTable(context.store).update(id, { share: applySharePolicy(folder.share, policy) });
    return folderEntityOf(context, id);
  },
};

registerEntityActions('DOCUMENT', DOCUMENT_ACTIONS);
registerEntityActions('PROJECT', FOLDER_ACTIONS);

/** Share policies of types another domain stores (chats, threads, calls). */
function genericSharePolicy(type: string): EntityActionHandlers['setSharePolicy'] {
  return (id, policy, context) => {
    const key = `${type}:${id}`;
    const row = sharesTable(context.store).get(key);
    sharesTable(context.store).upsert({
      id: key,
      share: applySharePolicy(row?.share, policy),
      directAccess: row?.directAccess ?? [],
    } satisfies ShareRow);
    return findSoupEntity({ entityType: type, entityId: id }, context) ?? [];
  };
}

// --- running mutations ------------------------------------------------------------------

type ActionName = keyof EntityActionHandlers;

function mutationError(errorCode: string, message: string) {
  return { __typename: 'GraphqlMutationError', errorCode, message };
}

function runOne(
  context: DemoGraphqlContext,
  ref: Ref,
  action: ActionName,
  call: (handlers: EntityActionHandlers) => EntityActionResult
) {
  const handlers: EntityActionHandlers = {
    ...(action === 'setSharePolicy' ? { setSharePolicy: genericSharePolicy(ref.type) } : {}),
    ...entityActions(ref.type),
  };
  if (!handlers[action]) {
    // Another domain's type without handlers: answer as unchanged, and say so.
    recordDemoIssue('graphql-default', 'MUTATION', `${action}:${ref.type}`, context.operationName ?? action, 'no entity action registered');
    const entity = findSoupEntity({ entityType: ref.type, entityId: ref.id }, context);
    if (!entity) return mutationError('NOT_FOUND', `${ref.type} ${ref.id} not found`);
    return { __typename: 'GraphqlMutationSuccess', effects: [updated(entity)] };
  }
  try {
    const result = call(handlers);
    if (result === null || result === undefined) {
      return mutationError('NOT_FOUND', `${ref.type} ${ref.id} not found`);
    }
    const effects = Array.isArray(result) ? result : [updated(result)];
    notifyDriveChange(context, ref, effects);
    return { __typename: 'GraphqlMutationSuccess', effects };
  } catch (error) {
    if (error instanceof EntityActionError) {
      return mutationError(error.errorCode, error.message);
    }
    console.error('[demo] entity action failed', error);
    return mutationError('INTERNAL', error instanceof Error ? error.message : String(error));
  }
}

function payload(results: unknown[]) {
  return { __typename: 'EntityMutationPayload', results };
}

// --- favorites -----------------------------------------------------------------------

const TYPE_OF_TYPENAME: Record<string, string> = {
  GraphqlSoupDocument: 'DOCUMENT',
  GraphqlSoupProject: 'PROJECT',
  GraphqlSoupChat: 'CHAT',
  GraphqlSoupChannel: 'CHANNEL',
  GraphqlSoupChannelMessage: 'CHANNEL_MESSAGE',
  GraphqlSoupEmailThread: 'EMAIL_THREAD',
  GraphqlSoupCall: 'CALL',
  GraphqlSoupInitiative: 'INITIATIVE',
  GraphqlSoupAgentSession: 'AGENT_SESSION',
  GraphqlSoupCrmCompany: 'CRM_COMPANY',
  GraphqlSoupCrmContact: 'CRM_CONTACT',
  GraphqlSoupCalendarEvent: 'CALENDAR_EVENT',
  GraphqlSoupForeignEntity: 'FOREIGN_ENTITY',
  GraphqlSoupHarness: 'HARNESS',
  GraphqlSoupTeam: 'TEAM',
  GraphqlSoupDatabaseRow: 'DATABASE_ROW',
};

/** Soup entity types that are also favorite types. */
const SOUP_TYPES = new Set(Object.values(TYPE_OF_TYPENAME));

function favoriteDetails(context: DemoGraphqlContext, entityType: string, entityId: string) {
  if (!SOUP_TYPES.has(entityType)) {
    return { fileType: null, documentSubType: null, channelType: null, channelId: null };
  }
  const entity = findSoupEntity({ entityType, entityId }, context);
  const subType = (entity?.subType as { __typename?: string } | null)?.__typename;
  return {
    fileType: typeof entity?.fileType === 'string' ? entity.fileType : null,
    documentSubType: subType ? subType.replace(/^Graphql|SubType$/g, '').toLowerCase() : null,
    channelType: typeof entity?.channelType === 'string' ? entity.channelType.toLowerCase() : null,
    channelId:
      typeof entity?.channelId === 'string'
        ? entity.channelId
        : entityType === 'CHANNEL'
          ? entityId
          : null,
  };
}

function viewerFavorites(context: DemoGraphqlContext) {
  return favoritesTable(context.store)
    .list((row) => row.userId === context.viewerId)
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

function graphqlFavorite(context: DemoGraphqlContext, row: ReturnType<typeof viewerFavorites>[number]) {
  return {
    __typename: 'GraphqlFavorite',
    id: row.favoriteId,
    entityType: row.entityType,
    entityId: row.entityId,
    sortOrder: row.sortOrder,
    createdAt: row.createdAt,
    ...favoriteDetails(context, row.entityType, row.entityId),
  };
}

/**
 * The Soup entity a favorite change updates, or undefined for favorite types
 * without one (databases, forms, routines …): the service answers those
 * with no effects, as the client's own optimistic answer does.
 */
function entityAfterFavorite(context: DemoGraphqlContext, ref: Ref, favorite: boolean): SoupEntity | undefined {
  const typename = Object.entries(TYPE_OF_TYPENAME).find(([, type]) => type === ref.type)?.[0];
  if (!typename) return undefined;
  const entity =
    (ref.type === 'DOCUMENT' ? docEntity(context, ref.id) : undefined) ??
    (ref.type === 'PROJECT' ? folderEntityOf(context, ref.id) : undefined) ??
    findSoupEntity({ entityType: ref.type, entityId: ref.id }, context);
  return {
    ...(entity ?? { __typename: typename, id: ref.id, entityType: ref.type }),
    isFavorited: favorite,
  } as SoupEntity;
}

function setFavorite(context: DemoGraphqlContext, ref: Ref, favorite: boolean) {
  const table = favoritesTable(context.store);
  const key = userKey(context.viewerId, ref.type, ref.id);
  if (favorite && !table.get(key)) {
    const max = Math.max(0, ...viewerFavorites(context).map((row) => row.sortOrder));
    table.insert({
      id: key,
      favoriteId: ids.fresh(),
      userId: context.viewerId,
      entityType: ref.type,
      entityId: ref.id,
      sortOrder: max + 1,
      createdAt: nowIso(context),
    });
  } else if (!favorite) {
    table.remove(key);
  }
  const item = entityAfterFavorite(context, ref, favorite);
  const effects: SoupPatch[] = item ? [updated(item)] : [];
  notifyDriveChange(context, ref, effects);
  const row = table.get(key);
  return {
    result: { __typename: 'GraphqlMutationSuccess', effects },
    favorite: row ? graphqlFavorite(context, row) : null,
  };
}

// --- resolvers -------------------------------------------------------------------------

function refs(args: Record<string, unknown>, key: string): Ref[] {
  return (args[key] as Ref[] | undefined) ?? [];
}

registerEach({
  User: {
    folders: (_source, _args, context) =>
      foldersTable(context.store)
        .list((folder) => !folder.deletedAt)
        .flatMap((folder) => {
          const entity = folderEntity(context.store, folder, context.viewerId);
          return entity ? [entity] : [];
        }),
    favorites: (_source, args, context) => {
      const filter = args.filter as { entityTypes?: string[]; entityIds?: string[] } | null;
      return viewerFavorites(context)
        .filter(
          (row) =>
            (!filter?.entityTypes?.length || filter.entityTypes.includes(row.entityType)) &&
            (!filter?.entityIds?.length || filter.entityIds.includes(row.entityId))
        )
        .map((row) => graphqlFavorite(context, row));
    },
    shareProvenance: (_source, args, context) =>
      ((args.entities as { entityType: string; entityId: string }[]) ?? []).flatMap((ref) => {
        const item =
          ref.entityType === 'DOCUMENT'
            ? getDocument(context.store, ref.entityId)
            : ref.entityType === 'PROJECT'
              ? foldersTable(context.store).get(ref.entityId)
              : undefined;
        const provenance = item ? shareProvenanceOf(item, context.viewerId) : null;
        return provenance
          ? [{ __typename: 'GraphqlEntityShareProvenance', entityType: ref.entityType, entityId: ref.entityId, ...provenance }]
          : [];
      }),
  },
  Mutation: {
    setFavorite: (_source, args, context) => ({
      __typename: 'SetFavoritePayload',
      ...setFavorite(context, args.entity as Ref, Boolean(args.favorite)),
    }),
    setEntityFavorite: (_source, args, context) =>
      setFavorite(context, args.entity as Ref, Boolean(args.favorite)).result,
    reorderFavorites: (_source, args, context) => {
      const order = ((args.input as { favorites?: Ref[] })?.favorites ?? []).map((ref) =>
        userKey(context.viewerId, ref.type, ref.id)
      );
      const table = favoritesTable(context.store);
      const rows = viewerFavorites(context);
      const ordered = [
        ...order.flatMap((key) => rows.filter((row) => row.id === key)),
        ...rows.filter((row) => !order.includes(row.id)),
      ];
      ordered.forEach((row, index) => table.update(row.id, { sortOrder: index + 1 }));
      return viewerFavorites(context).map((row) => graphqlFavorite(context, row));
    },
    renameEntities: (_source, args, context) =>
      payload(
        ((args.inputs as { entity: Ref; displayName: string }[]) ?? []).map((input) =>
          runOne(context, input.entity, 'rename', (h) => h.rename!(input.entity.id, input.displayName.trim(), context))
        )
      ),
    moveEntities: (_source, args, context) =>
      payload(
        ((args.inputs as { entity: Ref; projectId?: string | null }[]) ?? []).map((input) =>
          runOne(context, input.entity, 'move', (h) => h.move!(input.entity.id, input.projectId ?? null, context))
        )
      ),
    trashEntities: (_source, args, context) =>
      payload(refs(args, 'entities').map((ref) => runOne(context, ref, 'trash', (h) => h.trash!(ref.id, context)))),
    restoreEntities: (_source, args, context) =>
      payload(refs(args, 'entities').map((ref) => runOne(context, ref, 'restore', (h) => h.restore!(ref.id, context)))),
    deleteEntitiesPermanently: (_source, args, context) =>
      payload(
        refs(args, 'entities').map((ref) =>
          runOne(context, ref, 'deletePermanently', (h) => h.deletePermanently!(ref.id, context))
        )
      ),
    duplicateEntities: (_source, args, context) =>
      payload(
        ((args.inputs as { entity: Ref; displayName?: string | null }[]) ?? []).map((input) =>
          runOne(context, input.entity, 'duplicate', (h) =>
            h.duplicate!(input.entity.id, input.displayName ?? null, context)
          )
        )
      ),
    updateEntitySharePolicies: (_source, args, context) =>
      payload(
        ((args.inputs as { entity: Ref; policy: SharePolicyInput }[]) ?? []).map((input) =>
          runOne(context, input.entity, 'setSharePolicy', (h) =>
            h.setSharePolicy!(input.entity.id, input.policy, context)
          )
        )
      ),
    setEntityAppearance: (_source, args, context) => {
      const input = args.input as { entity: Ref; icon?: unknown; color?: unknown };
      const appearance =
        input.icon == null && input.color == null ? null : { icon: input.icon ?? null, color: input.color ?? null };
      if (input.entity.type === 'DOCUMENT' && getDocument(context.store, input.entity.id)) {
        patchDocument(context.store, input.entity.id, { appearance });
        const entity = docEntity(context, input.entity.id);
        return { __typename: 'GraphqlMutationSuccess', effects: entity ? [updated(entity)] : [] };
      }
      const entity = findSoupEntity({ entityType: input.entity.type, entityId: input.entity.id }, context);
      return {
        __typename: 'GraphqlMutationSuccess',
        effects: entity ? [updated({ ...entity, appearance })] : [],
      };
    },
  },
});

// `isFavorited` on every other Soup type reads the same favorites.
const favoriteFieldResolvers: DemoResolverMap = {};
for (const [typename, type] of Object.entries(TYPE_OF_TYPENAME)) {
  if (type === 'DOCUMENT' || type === 'PROJECT') continue;
  favoriteFieldResolvers[typename] = {
    isFavorited: (source, _args, context) => {
      const entity = source as { id?: string; isFavorited?: unknown };
      return (
        entity.isFavorited === true ||
        Boolean(entity.id && favoritesTable(context.store).get(userKey(context.viewerId, type, entity.id)))
      );
    },
  };
}
registerEach(favoriteFieldResolvers);


registerFavoriteLookup((entity, context) => {
  const type = TYPE_OF_TYPENAME[entity.__typename] ?? entity.entityType;
  return Boolean(favoritesTable(context.store).get(userKey(context.viewerId, type, entity.id)));
});
