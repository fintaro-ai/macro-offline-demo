/**
 * Seeds the Drive (storage-drive-projects domain): department folders,
 * 80+ files of every type, favorites, view history, share policies and a
 * pending access request. Documents go into the shared `documents` table;
 * a document another domain seeded under the same id or name is adopted
 * (filed into its folder) rather than duplicated.
 */
import type {
  AccessRequestRow,
  DirectGrant,
  DriveDocumentRow,
  DriveFolderRow,
  DriveSharePolicy,
  FavoriteRow,
  HistoryRow,
} from '../handlers/storage-drive-projects/model';
import {
  DRIVE_TABLES,
  NO_SHARING,
} from '../handlers/storage-drive-projects/model';
import type { DemoSeedContext } from './registry';
import { registerSeed } from './registry';
import {
  DRIVE_FOLDERS,
  DRIVE_ITEMS,
  type DriveShareSeed,
  TAGS,
} from './storage-drive-projects/catalog';
import {
  DRIVE_FAVORITES,
  type DriveFavoriteSeed,
  FAVORITE_ID_PREFIX,
} from './storage-drive-projects/favorites';

/**
 * 2: favorites come from one list (`storage-drive-projects/favorites.ts`).
 * 3: five HTML artifacts (dashboards) for Agents > Artifacts.
 * 4: design files (PSD, AI, Fig) and the Management-Cockpit artifact;
 *    Favorites gain SVG, design files, agent page and HTML page.
 * 5: a chat session is the first favorite; two web links in Sales DACH.
 */
export const DRIVE_SEED_VERSION = 5;

export function driveFolderId(ctx: Pick<DemoSeedContext, 'ids'>, key: string) {
  return ctx.ids.uuid(`drive-folder:${key}`);
}

export function driveDocumentId(
  ctx: Pick<DemoSeedContext, 'ids'>,
  key: string
) {
  return ctx.ids.uuid(`doc:${key}`);
}

export function driveTagId(ctx: Pick<DemoSeedContext, 'ids'>, key: string) {
  return ctx.ids.uuid(`drive-tag:${key}`);
}

function userIdOf(ctx: DemoSeedContext, key: string): string {
  const person = ctx.people.find((candidate) => candidate.key === key);
  return person?.userId ?? ctx.people[0]!.userId;
}

function daysAgo(ctx: DemoSeedContext, days: number): string {
  return ctx.at({ minutes: -Math.round(days * 24 * 60) });
}

function policyOf(
  ctx: DemoSeedContext,
  seed: DriveShareSeed
): { share: DriveSharePolicy; directAccess: DirectGrant[] } {
  switch (seed.kind) {
    case 'private':
      return { share: { ...NO_SHARING }, directAccess: [] };
    case 'team':
      return {
        share: { ...NO_SHARING, teamShareAccessLevel: seed.level },
        directAccess: [],
      };
    case 'link':
      return {
        share: {
          ...NO_SHARING,
          linkShare: 'PUBLIC',
          linkShareAccessLevel: seed.level,
          teamShareAccessLevel: 'view',
        },
        directAccess: [],
      };
    case 'channel':
      return {
        share: {
          ...NO_SHARING,
          channels: [
            {
              channelId: ctx.ids.uuid(`channel:${seed.channel}`),
              channelName: seed.name,
              accessLevel: seed.level,
            },
          ],
        },
        directAccess: [],
      };
    case 'direct':
      return {
        share: { ...NO_SHARING },
        directAccess: seed.people.map((key) => ({
          userId: userIdOf(ctx, key),
          accessLevel: seed.level,
        })),
      };
  }
}

/** Short SHA-like hex, stable per key. */
function shaOf(ctx: DemoSeedContext, key: string): string {
  return ctx.ids.uuid(`sha:${key}`).replaceAll('-', '');
}

/**
 * The id of a seeded favorite: a Drive item's resolved id, a Drive folder's
 * id, or the id the owning domain's seed gives the key.
 */
export function favoriteEntityId(
  ctx: Pick<DemoSeedContext, 'ids'>,
  seed: DriveFavoriteSeed,
  documentIdByKey: ReadonlyMap<string, string> = new Map()
): string {
  if (seed.entityType === 'DOCUMENT') {
    return documentIdByKey.get(seed.key) ?? driveDocumentId(ctx, seed.key);
  }
  if (seed.entityType === 'PROJECT') return driveFolderId(ctx, seed.key);
  return ctx.ids.uuid(`${FAVORITE_ID_PREFIX[seed.entityType]}${seed.key}`);
}

function normalizeName(name: unknown): string {
  return typeof name === 'string'
    ? name.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')
    : '';
}

registerSeed(
  'storage-drive-projects',
  (world, ctx) => {
    const viewer = ctx.people[0]!;
    const documents = (world.tables[DRIVE_TABLES.documents] ??= {}) as Record<
      string,
      Record<string, unknown>
    >;
    const folders: Record<string, DriveFolderRow> = {};
    const favorites: Record<string, FavoriteRow> = {};
    const history: Record<string, HistoryRow> = {};
    let favoriteOrder = 1;

    const view = (entityType: string, id: string, days: number | undefined) => {
      if (days === undefined) return;
      const key = `${viewer.userId}|${entityType}|${id}`;
      history[key] = {
        id: key,
        userId: viewer.userId,
        entityType,
        entityId: id,
        viewedAt: daysAgo(ctx, days),
      };
    };
    const favorite = (entityType: string, id: string) => {
      const key = `${viewer.userId}|${entityType}|${id}`;
      favorites[key] = {
        id: key,
        favoriteId: ctx.ids.uuid(`favorite:${key}`),
        userId: viewer.userId,
        entityType,
        entityId: id,
        sortOrder: favoriteOrder++,
        createdAt: daysAgo(ctx, 30 - favoriteOrder),
      };
    };

    for (const seed of DRIVE_FOLDERS) {
      const id = driveFolderId(ctx, seed.key);
      const { share, directAccess } = policyOf(ctx, seed.share);
      folders[id] = {
        id,
        name: ctx.text(seed.name),
        ownerId: userIdOf(ctx, seed.owner),
        parentId: seed.parent ? driveFolderId(ctx, seed.parent) : null,
        createdAt: daysAgo(ctx, seed.created),
        updatedAt: daysAgo(ctx, seed.updated),
        deletedAt:
          seed.trashed === undefined ? null : daysAgo(ctx, seed.trashed),
        share,
        directAccess,
      };
      view('PROJECT', id, seed.viewed);
    }

    // The id each Drive item ended up with (another domain's, when adopted).
    const documentIdByKey = new Map<string, string>();

    // Documents other domains already seeded, by id and by name.
    const byName = new Map<string, string>();
    for (const [id, row] of Object.entries(documents)) {
      const name = normalizeName(row.name ?? row.documentName ?? row.title);
      if (name) byName.set(name, id);
    }

    for (const seed of DRIVE_ITEMS) {
      const intended = driveDocumentId(ctx, seed.key);
      const existingId =
        (documents[intended] ? intended : undefined) ??
        byName.get(normalizeName(ctx.text(seed.name))) ??
        byName.get(normalizeName(seed.name.de)) ??
        byName.get(normalizeName(seed.name.en));
      const id = existingId ?? intended;
      const existing = documents[id];
      const { share, directAccess } = policyOf(
        ctx,
        seed.share ?? { kind: 'team', level: 'view' }
      );
      const ownerId = userIdOf(ctx, seed.owner);
      const name = ctx.text(seed.name);
      const row: DriveDocumentRow = {
        id,
        name,
        documentName: name,
        ownerId,
        owner: ownerId,
        fileType: seed.fileType,
        subType: null,
        projectId: seed.folder ? driveFolderId(ctx, seed.folder) : null,
        createdAt: daysAgo(ctx, seed.created),
        updatedAt: daysAgo(ctx, seed.updated),
        deletedAt:
          seed.trashed === undefined ? null : daysAgo(ctx, seed.trashed),
        documentVersionId: 1,
        sha: shaOf(ctx, seed.key),
        isEmailAttachment: Boolean(seed.attachmentFrom),
        attachmentFrom: seed.attachmentFrom ?? null,
        share,
        directAccess,
        tagIds: (seed.tags ?? []).map((tag) => driveTagId(ctx, tag)),
        sizeBytes: (seed.sizeKb ?? 12) * 1024,
        lastEditorId: seed.editor ? userIdOf(ctx, seed.editor) : ownerId,
        drive: true,
      };
      // Another domain's row keeps its own fields (content, versions, …).
      documents[id] = existing
        ? {
            ...row,
            ...existing,
            projectId: row.projectId,
            share,
            directAccess,
            tagIds: row.tagIds,
            isEmailAttachment: row.isEmailAttachment,
            drive: true,
          }
        : row;
      view('DOCUMENT', id, seed.viewed);
      documentIdByKey.set(seed.key, id);
    }

    for (const seed of DRIVE_FAVORITES) {
      favorite(seed.entityType, favoriteEntityId(ctx, seed, documentIdByKey));
    }

    // A teammate asks for access to Lena's private notes.
    const requested = driveDocumentId(ctx, 'ideen-2027');
    const requests: Record<string, AccessRequestRow> = {
      [ctx.ids.uuid('access-request:ideen-2027:lukas')]: {
        id: ctx.ids.uuid('access-request:ideen-2027:lukas'),
        entityType: 'document',
        entityId: requested,
        requesterId: userIdOf(ctx, 'lukas'),
        requestedLevel: 'comment',
        grantedLevel: null,
        status: 'pending',
        revision: 1,
        createdAt: daysAgo(ctx, 0.08),
        updatedAt: daysAgo(ctx, 0.08),
        resolvedAt: null,
      },
      [ctx.ids.uuid('access-request:gesellschaftervertrag:anna')]: {
        id: ctx.ids.uuid('access-request:gesellschaftervertrag:anna'),
        entityType: 'document',
        entityId: driveDocumentId(ctx, 'gesellschaftervertrag'),
        requesterId: userIdOf(ctx, 'anna'),
        requestedLevel: 'view',
        grantedLevel: null,
        status: 'pending',
        revision: 1,
        createdAt: daysAgo(ctx, 1.2),
        updatedAt: daysAgo(ctx, 1.2),
        resolvedAt: null,
      },
    };

    world.tables[DRIVE_TABLES.folders] = {
      ...world.tables[DRIVE_TABLES.folders],
      ...folders,
    };
    world.tables[DRIVE_TABLES.favorites] = {
      ...world.tables[DRIVE_TABLES.favorites],
      ...favorites,
    };
    world.tables[DRIVE_TABLES.history] = {
      ...world.tables[DRIVE_TABLES.history],
      ...history,
    };
    world.tables[DRIVE_TABLES.accessRequests] = {
      ...world.tables[DRIVE_TABLES.accessRequests],
      ...requests,
    };
    world.kv['storage-drive-projects:tags'] = TAGS.map((tag, index) => ({
      id: driveTagId(ctx, tag.key),
      value: ctx.text(tag.name),
      color: tag.color,
      displayOrder: index,
    }));
  },
  { version: DRIVE_SEED_VERSION }
);
