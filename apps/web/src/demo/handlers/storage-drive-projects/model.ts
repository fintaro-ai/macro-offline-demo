/**
 * The Drive's store: documents (the shared `documents` table, which the
 * documents domain renders), folders (`GraphqlSoupProject`), favorites,
 * view history, share policies, direct grants and access requests, and how
 * each becomes a GraphQL Soup entity or a REST item.
 *
 * Rows of `documents` may come from other domains with fewer fields
 * (`documentName`, `owner`, …): every read goes through the accessors here.
 */
import type { DemoGraphqlContext } from '../../graphql/resolvers';
import type { SoupEntity } from '../../graphql/soup/entities';
import { DEMO_PEOPLE, DEMO_TEAM, findDemoPerson } from '../../seed/world';
import { ids } from '../../store/ids';
import type { DemoStore } from '../../store/store';

export const DRIVE_TABLES = {
  documents: 'documents',
  folders: 'drive_folders',
  favorites: 'drive_favorites',
  history: 'drive_history',
  accessRequests: 'drive_access_requests',
  shares: 'drive_shares',
} as const;

export type AccessLevel = 'view' | 'comment' | 'edit' | 'owner';

const LEVEL_RANK: Record<AccessLevel, number> = {
  view: 1,
  comment: 2,
  edit: 3,
  owner: 4,
};

export type DriveChannelShare = {
  channelId: string;
  channelName?: string | null;
  accessLevel: AccessLevel;
};

/** Link, team and channel sharing of one item (REST `SharePermissionV2`). */
export type DriveSharePolicy = {
  linkShare: 'PUBLIC' | 'TEAM' | null;
  linkShareAccessLevel: AccessLevel | null;
  teamShareAccessLevel: AccessLevel | null;
  channels: DriveChannelShare[];
};

export type DirectGrant = { userId: string; accessLevel: AccessLevel };

export type DriveDocumentRow = {
  id: string;
  name: string;
  /** The same name, for readers of `DocumentMetadata`. */
  documentName?: string;
  ownerId: string;
  owner?: string;
  fileType: string | null;
  subType?: string | null;
  projectId: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  documentVersionId?: number;
  sha?: string | null;
  isEmailAttachment?: boolean;
  attachmentFrom?: string | null;
  share?: DriveSharePolicy;
  directAccess?: DirectGrant[];
  appearance?: unknown;
  tagIds?: string[];
  sizeBytes?: number;
  lastEditorId?: string | null;
  /** Set by this domain's seed and writes. */
  drive?: boolean;
};

export type DriveFolderRow = {
  id: string;
  name: string;
  ownerId: string;
  parentId: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  share: DriveSharePolicy;
  directAccess: DirectGrant[];
};

export type FavoriteRow = {
  /** `<userId>|<TYPE>|<entityId>` */
  id: string;
  favoriteId: string;
  userId: string;
  entityType: string;
  entityId: string;
  sortOrder: number;
  createdAt: string;
};

export type HistoryRow = {
  /** `<userId>|<TYPE>|<entityId>` */
  id: string;
  userId: string;
  entityType: string;
  entityId: string;
  viewedAt: string;
};

export type AccessRequestRow = {
  id: string;
  entityType: string;
  entityId: string;
  requesterId: string;
  requestedLevel: AccessLevel;
  grantedLevel: AccessLevel | null;
  status: 'pending' | 'approved' | 'denied' | 'cancelled';
  revision: number;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
};

/** Share policy and grants of an entity this domain does not store (chats, threads, calls). */
export type ShareRow = {
  /** `<TYPE>:<entityId>` */
  id: string;
  share: DriveSharePolicy;
  directAccess: DirectGrant[];
};

export const NO_SHARING: DriveSharePolicy = {
  linkShare: null,
  linkShareAccessLevel: null,
  teamShareAccessLevel: null,
  channels: [],
};

// --- tables ----------------------------------------------------------------

export function documentsTable(store: DemoStore) {
  return store.table<DriveDocumentRow>(DRIVE_TABLES.documents);
}
export function foldersTable(store: DemoStore) {
  return store.table<DriveFolderRow>(DRIVE_TABLES.folders);
}
export function favoritesTable(store: DemoStore) {
  return store.table<FavoriteRow>(DRIVE_TABLES.favorites);
}
export function historyTable(store: DemoStore) {
  return store.table<HistoryRow>(DRIVE_TABLES.history);
}
export function accessRequestsTable(store: DemoStore) {
  return store.table<AccessRequestRow>(DRIVE_TABLES.accessRequests);
}
export function sharesTable(store: DemoStore) {
  return store.table<ShareRow>(DRIVE_TABLES.shares);
}

export function userKey(userId: string, entityType: string, entityId: string) {
  return `${userId}|${entityType.toUpperCase()}|${entityId}`;
}

// --- reading rows of any shape ---------------------------------------------

type LooseRow = Record<string, unknown> & { id: string };

function stringOf(row: LooseRow, ...keys: string[]): string | null {
  for (const key of keys) {
    const value = row[key];
    if (typeof value === 'string' && value) return value;
  }
  return null;
}

/** A `documents` row normalized to this domain's shape (rows of other domains included). */
const SUB_TYPE_NAMES: Record<string, string> = {
  GraphqlTaskSubType: 'task',
  GraphqlSnippetSubType: 'snippet',
  GraphqlSkillSubType: 'skill',
  GraphqlInitiativeDescriptionSubType: 'initiative_description',
};

function subTypeName(value: unknown): string | null {
  if (typeof value === 'string') return value || null;
  if (typeof value !== 'object' || value === null) return null;
  const record = value as Record<string, unknown>;
  if (typeof record.__typename === 'string') {
    return SUB_TYPE_NAMES[record.__typename] ?? null;
  }
  return typeof record.type === 'string' ? record.type : null;
}

/** A `documents` row normalized to this domain's shape (rows of other domains included). */
export function normalizeDocument(raw: DriveDocumentRow): DriveDocumentRow {
  const row = raw as unknown as LooseRow;
  const created =
    stringOf(row, 'createdAt', 'created_at') ?? new Date(0).toISOString();
  return {
    ...raw,
    name: stringOf(row, 'name', 'documentName', 'title') ?? '',
    ownerId:
      stringOf(row, 'ownerId', 'owner', 'userId') ?? DEMO_PEOPLE[0]!.userId,
    fileType: stringOf(row, 'fileType', 'file_type'),
    subType: subTypeName(row.documentSubType) ?? subTypeName(row.subType),
    projectId: stringOf(row, 'projectId', 'project_id'),
    createdAt: created,
    updatedAt: stringOf(row, 'updatedAt', 'updated_at') ?? created,
    deletedAt: stringOf(row, 'deletedAt', 'deleted_at'),
  };
}

export function allDocuments(store: DemoStore): DriveDocumentRow[] {
  return documentsTable(store).list().map(normalizeDocument);
}

export function getDocument(
  store: DemoStore,
  id: string
): DriveDocumentRow | undefined {
  const row = documentsTable(store).get(id);
  return row ? normalizeDocument(row) : undefined;
}

/** Writes fields of a document under both naming conventions. */
export function patchDocument(
  store: DemoStore,
  id: string,
  patch: Partial<DriveDocumentRow>
): DriveDocumentRow | undefined {
  const extra: Partial<DriveDocumentRow> = {};
  if (patch.name !== undefined) extra.documentName = patch.name;
  if (patch.ownerId !== undefined) extra.owner = patch.ownerId;
  const next = documentsTable(store).update(id, { ...patch, ...extra });
  return next ? normalizeDocument(next) : undefined;
}

// --- people and access -------------------------------------------------------

const TEAM_MEMBER_IDS = new Set(DEMO_PEOPLE.map((person) => person.userId));

export function isTeamMember(userId: string): boolean {
  return TEAM_MEMBER_IDS.has(userId) || Boolean(findDemoPerson(userId));
}

export function personName(userId: string): string {
  return findDemoPerson(userId)?.name ?? userId.replace(/^macro\|/, '');
}

export const DEMO_TEAM_ID = ids.uuid(`team:${DEMO_TEAM.key}`);

function maxLevel(levels: (AccessLevel | null | undefined)[]): AccessLevel | null {
  let best: AccessLevel | null = null;
  for (const level of levels) {
    if (!level) continue;
    if (!best || LEVEL_RANK[level] > LEVEL_RANK[best]) best = level;
  }
  return best;
}

type Shareable = {
  ownerId: string;
  share?: DriveSharePolicy;
  directAccess?: DirectGrant[];
};

/** The viewer's level on an item, from ownership, grants and policies. */
export function accessLevelOf(
  item: Shareable,
  viewerId: string
): AccessLevel | null {
  if (item.ownerId === viewerId) return 'owner';
  const share = item.share ?? NO_SHARING;
  const direct = item.directAccess?.find(
    (grant) => grant.userId === viewerId
  )?.accessLevel;
  const member = isTeamMember(viewerId);
  return maxLevel([
    direct,
    member ? share.teamShareAccessLevel : null,
    member ? share.channels[0]?.accessLevel : null,
    share.linkShare === 'PUBLIC' || (share.linkShare === 'TEAM' && member)
      ? (share.linkShareAccessLevel ?? 'view')
      : null,
  ]);
}

/** Rows from other domains carry no policy: they stay visible to the team. */
function effectiveShare(row: DriveDocumentRow): Shareable {
  if (row.share || row.directAccess) return row;
  const teamAccess = (row as { teamAccess?: unknown }).teamAccess;
  return {
    ownerId: row.ownerId,
    share: {
      ...NO_SHARING,
      teamShareAccessLevel:
        teamAccess === 'view' || teamAccess === 'comment' ? teamAccess : 'edit',
    },
  };
}

export function documentAccess(
  store: DemoStore,
  row: DriveDocumentRow,
  viewerId: string
): AccessLevel | null {
  const own = accessLevelOf(effectiveShare(row), viewerId);
  if (own) return own;
  // Inside a folder the viewer can open, a document inherits its level.
  const folder = row.projectId
    ? foldersTable(store).get(row.projectId)
    : undefined;
  return folder ? folderAccess(store, folder, viewerId) : null;
}

export function folderAccess(
  store: DemoStore,
  folder: DriveFolderRow,
  viewerId: string,
  depth = 0
): AccessLevel | null {
  const own = accessLevelOf(folder, viewerId);
  if (own || !folder.parentId || depth > 12) return own;
  const parent = foldersTable(store).get(folder.parentId);
  return parent ? folderAccess(store, parent, viewerId, depth + 1) : null;
}

/** Viewer-relative provenance of a shared item (Drive "Shared with me"). */
export type ShareProvenance = {
  kind: 'DIRECT' | 'DM' | 'CHANNEL' | 'TEAM';
  channelId: string | null;
  channelName: string | null;
  teamId: string | null;
  teamName: string | null;
};

export function shareProvenanceOf(
  item: Shareable,
  viewerId: string
): ShareProvenance | null {
  if (item.ownerId === viewerId) return null;
  const base = { channelId: null, channelName: null, teamId: null, teamName: null };
  if (item.directAccess?.some((grant) => grant.userId === viewerId)) {
    return { kind: 'DIRECT', ...base };
  }
  const share = item.share ?? NO_SHARING;
  const channel = share.channels[0];
  if (channel) {
    return {
      ...base,
      kind: 'CHANNEL',
      channelId: channel.channelId,
      channelName: channel.channelName ?? null,
    };
  }
  if (share.teamShareAccessLevel || share.linkShare === 'TEAM') {
    return {
      ...base,
      kind: 'TEAM',
      teamId: DEMO_TEAM_ID,
      teamName: DEMO_TEAM.name,
    };
  }
  if (share.linkShare === 'PUBLIC') return { kind: 'TEAM', ...base, teamId: DEMO_TEAM_ID, teamName: DEMO_TEAM.name };
  return null;
}

/** `GraphqlShareSource` of an item for the viewer (`ss` literal). */
export function shareSourceOf(
  item: Shareable,
  viewerId: string
): 'DIRECT' | 'TEAM_OR_CHANNEL' | null {
  const provenance = shareProvenanceOf(item, viewerId);
  if (!provenance) return null;
  return provenance.kind === 'DIRECT' || provenance.kind === 'DM'
    ? 'DIRECT'
    : 'TEAM_OR_CHANNEL';
}

// --- history and favorites ------------------------------------------------------

export function viewedAtOf(
  store: DemoStore,
  userId: string,
  entityType: string,
  entityId: string
): string | null {
  return (
    historyTable(store).get(userKey(userId, entityType, entityId))?.viewedAt ??
    null
  );
}

export function isFavorite(
  store: DemoStore,
  userId: string,
  entityType: string,
  entityId: string
): boolean {
  return Boolean(
    favoritesTable(store).get(userKey(userId, entityType, entityId))
  );
}

// --- GraphQL entities -------------------------------------------------------------

const UPPER_LEVEL: Record<AccessLevel, string> = {
  view: 'VIEW',
  comment: 'COMMENT',
  edit: 'EDIT',
  owner: 'OWNER',
};

export function graphqlLevel(level: AccessLevel | null): string | null {
  return level ? UPPER_LEVEL[level] : null;
}

function permission(level: AccessLevel | null) {
  return level
    ? {
        __typename: 'GraphqlAccessLevelPermission',
        accessLevel: UPPER_LEVEL[level],
      }
    : null;
}

const SUB_TYPES: Record<string, string> = {
  task: 'GraphqlTaskSubType',
  snippet: 'GraphqlSnippetSubType',
  skill: 'GraphqlSkillSubType',
  initiative_description: 'GraphqlInitiativeDescriptionSubType',
};

function subTypeObject(subType: string | null | undefined) {
  const typename = subType ? SUB_TYPES[subType.toLowerCase()] : undefined;
  if (!typename) return null;
  return typename === 'GraphqlTaskSubType'
    ? { __typename: typename, isCompleted: false }
    : { __typename: typename };
}

export type TagLookup = (tagIds: readonly string[]) => unknown[];

/** The Soup entity of a document for the viewer, or undefined when hidden. */
export function documentEntity(
  store: DemoStore,
  row: DriveDocumentRow,
  viewerId: string,
  tagProperties?: TagLookup
): SoupEntity | undefined {
  const access = documentAccess(store, row, viewerId);
  if (!access) return undefined;
  const viewedAt = viewedAtOf(store, viewerId, 'DOCUMENT', row.id);
  const provenance = shareProvenanceOf(effectiveShare(row), viewerId);
  return {
    __typename: 'GraphqlSoupDocument',
    id: row.id,
    entityType: 'DOCUMENT',
    cacheProjection: null,
    displayName: row.name,
    name: row.name,
    ownerId: row.ownerId,
    ownerType: 'USER',
    fileType: row.fileType,
    projectId: row.projectId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    viewedAt,
    deletedAt: row.deletedAt,
    subType: subTypeObject(row.subType),
    appearance: row.appearance ?? null,
    taskDependencies: null,
    dependentTasks: [],
    frecencyScore: null,
    isFavorited: isFavorite(store, viewerId, 'DOCUMENT', row.id),
    viewerPermission: permission(access),
    metadata: {
      ownerId: row.ownerId,
      ownerType: 'USER',
      parent: null,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      viewedAt,
      deletedAt: row.deletedAt,
    },
    properties: tagProperties?.(row.tagIds ?? []) ?? [],
    // Filter inputs (not schema fields).
    isEmailAttachment: Boolean(row.isEmailAttachment),
    attachmentFrom: row.attachmentFrom ?? null,
    shareSource: provenance
      ? provenance.kind === 'DIRECT' || provenance.kind === 'DM'
        ? 'DIRECT'
        : 'TEAM_OR_CHANNEL'
      : null,
    tagIds: row.tagIds ?? [],
  };
}

export function folderEntity(
  store: DemoStore,
  folder: DriveFolderRow,
  viewerId: string
): SoupEntity | undefined {
  const access = folderAccess(store, folder, viewerId);
  if (!access) return undefined;
  const viewedAt = viewedAtOf(store, viewerId, 'PROJECT', folder.id);
  const source = shareSourceOf(folder, viewerId);
  return {
    __typename: 'GraphqlSoupProject',
    id: folder.id,
    entityType: 'PROJECT',
    cacheProjection: null,
    displayName: folder.name,
    name: folder.name,
    ownerId: folder.ownerId,
    ownerType: 'USER',
    parentId: folder.parentId,
    createdAt: folder.createdAt,
    updatedAt: folder.updatedAt,
    viewedAt,
    deletedAt: folder.deletedAt,
    frecencyScore: null,
    properties: [],
    isFavorited: isFavorite(store, viewerId, 'PROJECT', folder.id),
    viewerPermission: permission(access),
    metadata: {
      ownerId: folder.ownerId,
      ownerType: 'USER',
      parent: null,
      createdAt: folder.createdAt,
      updatedAt: folder.updatedAt,
      viewedAt,
      deletedAt: folder.deletedAt,
    },
    shareSource: source,
  };
}

export function viewerOf(context: Pick<DemoGraphqlContext, 'viewerId'>) {
  return context.viewerId;
}

// --- REST items ---------------------------------------------------------------------

export function restDocumentItem(
  store: DemoStore,
  row: DriveDocumentRow,
  viewerId: string
) {
  return {
    type: 'document' as const,
    id: row.id,
    name: row.name,
    owner: row.ownerId,
    fileType: row.fileType ?? undefined,
    projectId: row.projectId ?? undefined,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    deletedAt: row.deletedAt ?? undefined,
    documentVersionId: row.documentVersionId ?? 1,
    sha: row.sha ?? undefined,
    subType: row.subType ? { type: row.subType } : undefined,
    viewedAt: viewedAtOf(store, viewerId, 'DOCUMENT', row.id) ?? undefined,
  };
}

export function restFolderItem(
  store: DemoStore,
  folder: DriveFolderRow,
  viewerId: string
) {
  return {
    type: 'project' as const,
    id: folder.id,
    name: folder.name,
    userId: folder.ownerId,
    parentId: folder.parentId ?? undefined,
    createdAt: folder.createdAt,
    updatedAt: folder.updatedAt,
    deletedAt: folder.deletedAt ?? undefined,
    viewedAt: viewedAtOf(store, viewerId, 'PROJECT', folder.id) ?? undefined,
  };
}

/** Folder names from the root down to (and including) a folder. */
export function folderPath(store: DemoStore, folderId: string | null): DriveFolderRow[] {
  const path: DriveFolderRow[] = [];
  let current = folderId ? foldersTable(store).get(folderId) : undefined;
  while (current && path.length < 16) {
    path.unshift(current);
    current = current.parentId
      ? foldersTable(store).get(current.parentId)
      : undefined;
  }
  return path;
}

/** Every folder below a folder (not the folder itself). */
export function descendantFolders(
  store: DemoStore,
  folderId: string
): DriveFolderRow[] {
  const all = foldersTable(store).list();
  const result: DriveFolderRow[] = [];
  const queue = [folderId];
  while (queue.length) {
    const parent = queue.shift()!;
    for (const folder of all) {
      if (folder.parentId === parent && !result.includes(folder)) {
        result.push(folder);
        queue.push(folder.id);
      }
    }
  }
  return result;
}

/** REST `SharePermissionV2` of a policy. */
export function sharePermissionV2(
  id: string,
  ownerId: string,
  share: DriveSharePolicy
) {
  return {
    id,
    owner: ownerId,
    linkShare: share.linkShare,
    linkShareAccessLevel: share.linkShareAccessLevel,
    teamShareAccessLevel: share.teamShareAccessLevel,
    channelSharePermissions: share.channels.map((channel) => ({
      channel_id: channel.channelId,
      access_level: channel.accessLevel,
    })),
  };
}
