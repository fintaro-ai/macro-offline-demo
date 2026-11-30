/**
 * The Drive domain against the app's own GraphQL documents, over a seeded
 * in-memory world (no browser): lists, folders, favorites, history, trash,
 * rename/move/duplicate/delete and sharing.
 *
 *   bunx vitest run --project demo src/demo/handlers/storage-drive-projects
 */
import {
  DeleteEntitiesPermanentlyDocument,
  DriveFoldersDocument,
  DuplicateEntitiesDocument,
  FavoritesDocument,
  ItemPreviewsDocument,
  MoveEntitiesDocument,
  RenameEntitiesDocument,
  ReorderFavoritesDocument,
  RestoreEntitiesDocument,
  SetFavoriteDocument,
  SoupDocument,
  TrashEntitiesDocument,
  UpdateEntitySharePoliciesDocument,
} from '@service-storage/graphql/generated/graphql';
import { beforeAll, describe, expect, it } from 'vitest';
import { executeDemoDocument } from '../../graphql/executor';
import '../../seed/world';
import '../../seed/auth';
import '../../seed/storage-drive-projects';
import { seedWorld } from '../../seed/index';
import { driveDocumentId, driveFolderId } from '../../seed/storage-drive-projects';
import { ids } from '../../store/ids';
import { setDemoStore } from '../../store/current';
import { DemoStore } from '../../store/store';
import './soup';
import './graphql';
import { documentsTable, foldersTable } from './model';

const NIL = '00000000-0000-0000-0000-000000000000';
const LENA = 'macro|lena.hofer@alpenblick.example';

let store: DemoStore;

async function load(locale: 'de' | 'en') {
  store = new DemoStore(locale);
  await store.load({ locale, version: 1, seed: seedWorld, hooks: [] });
  setDemoStore(store);
}

function excluded() {
  return {
    agentSessionFilter: { literal: { id: NIL } },
    calendarEventFilter: { literal: { id: NIL } },
    callFilter: { literal: { callId: NIL } },
    channelFilter: { literal: { channelId: NIL } },
    channelThreadFilter: { literal: { channelId: NIL } },
    chatFilter: { literal: { chatId: NIL } },
    crmCompanyFilter: { literal: { id: NIL } },
    emailFilter: { tree: { literal: { threadId: NIL } } },
    foreignEntityFilter: { literal: { id: NIL } },
  };
}

async function soup(filters: Record<string, unknown>, extra: Record<string, unknown> = {}) {
  const result = await executeDemoDocument({
    document: SoupDocument,
    operationName: 'Soup',
    variables: { input: { initial: { limit: 500, expand: true, filters, ...extra } } } as never,
  });
  expect(result.errors).toBeUndefined();
  return result.data!.user.soup.items as { __typename: string; id: string; [key: string]: unknown }[];
}

async function myDrive() {
  return soup({
    ...excluded(),
    projectFilter: { literal: { projectId: NIL } },
    documentFilter: {
      and: {
        left: {
          and: {
            left: { not: { literal: { subType: 'TASK' } } },
            right: { literal: { isEmailAttachment: false } },
          },
        },
        right: { literal: { owner: LENA } },
      },
    },
  });
}

describe('Drive (de)', () => {
  beforeAll(() => load('de'));

  it('seeds a busy Drive', () => {
    expect(documentsTable(store).count()).toBeGreaterThanOrEqual(80);
    expect(foldersTable(store).count()).toBeGreaterThanOrEqual(25);
  });

  it('lists My Drive: owned, no attachments, not trashed', async () => {
    const items = await myDrive();
    expect(items.length).toBeGreaterThan(15);
    expect(items.every((item) => item.__typename === 'GraphqlSoupDocument')).toBe(true);
    expect(items.every((item) => item.ownerId === LENA)).toBe(true);
    expect(items.some((item) => item.documentName === 'Q1-2027-OKRs')).toBe(true);
    expect(items.some((item) => item.deletedAt)).toBe(false);
  });

  it('lists shared items by provenance', async () => {
    const shared = await soup({
      ...excluded(),
      projectFilter: { literal: { projectId: NIL } },
      documentFilter: { not: { literal: { owner: LENA } } },
    });
    expect(shared.length).toBeGreaterThan(30);
    const direct = await soup({
      ...excluded(),
      projectFilter: { literal: { projectId: NIL } },
      documentFilter: {
        and: { left: { not: { literal: { owner: LENA } } }, right: { literal: { shareSource: 'DIRECT' } } },
      },
    });
    expect(direct.length).toBeGreaterThan(3);
    expect(direct.length).toBeLessThan(shared.length);
  });

  it('lists a folder: sub-folders and files', async () => {
    const folder = driveFolderId({ ids }, 'vertrieb');
    const items = await soup({
      ...excluded(),
      documentFilter: { literal: { projectId: folder } },
      projectFilter: { literal: { projectId: folder } },
    });
    const names = items.map((item) => item.documentName ?? item.projectName);
    expect(names).toContain('Angebote 2026');
    expect(names).toContain('Preisliste 2027');
    expect(names).not.toContain('Preisliste 2026 (veraltet)');
  });

  it('answers DriveFolders, Favorites and previews', async () => {
    const folders = await executeDemoDocument({ document: DriveFoldersDocument, operationName: 'DriveFolders', variables: {} });
    expect(folders.errors).toBeUndefined();
    expect(folders.data!.user.folders.length).toBeGreaterThan(20);
    const favorites = await executeDemoDocument({ document: FavoritesDocument, operationName: 'Favorites', variables: { filter: null } });
    expect(favorites.errors).toBeUndefined();
    expect(favorites.data!.user.favorites.length).toBeGreaterThanOrEqual(8);
    const previews = await executeDemoDocument({
      document: ItemPreviewsDocument,
      operationName: 'ItemPreviews',
      variables: {
        input: {
          initial: {
            limit: 50,
            filters: { ...excluded(), projectFilter: { literal: { projectIdSelf: driveFolderId({ ids }, 'produkt') } }, documentFilter: { literal: { id: driveDocumentId({ ids }, 'roadmap-2027') } } },
          },
        },
      } as never,
    });
    expect(previews.errors).toBeUndefined();
    expect(previews.data!.user.soup.items.length).toBe(2);
  });

  it('renames, moves, duplicates, trashes, restores and deletes', async () => {
    const id = driveDocumentId({ ids }, 'ideen-2027');
    const target = driveFolderId({ ids }, 'gf-strategie');
    const rename = await executeDemoDocument({ document: RenameEntitiesDocument, operationName: 'RenameEntities', variables: { inputs: [{ entity: { type: 'DOCUMENT', id }, displayName: 'Ideen 2027' }] } });
    expect(rename.errors).toBeUndefined();
    expect(rename.data!.renameEntities.results[0]!.__typename).toBe('GraphqlMutationSuccess');
    expect(documentsTable(store).get(id)!.name).toBe('Ideen 2027');

    const move = await executeDemoDocument({ document: MoveEntitiesDocument, operationName: 'MoveEntities', variables: { inputs: [{ entity: { type: 'DOCUMENT', id }, projectId: target }] } });
    expect(move.errors).toBeUndefined();
    expect(documentsTable(store).get(id)!.projectId).toBe(target);

    const duplicate = await executeDemoDocument({ document: DuplicateEntitiesDocument, operationName: 'DuplicateEntities', variables: { inputs: [{ entity: { type: 'DOCUMENT', id } }] } });
    expect(duplicate.errors).toBeUndefined();
    const result = duplicate.data!.duplicateEntities.results[0]!;
    expect(result.__typename).toBe('GraphqlMutationSuccess');
    const copy = result.__typename === 'GraphqlMutationSuccess' ? result.effects[0] : undefined;
    expect(copy?.__typename === 'SoupUpdated' && copy.item.__typename).toBe('GraphqlSoupDocument');

    const trash = await executeDemoDocument({ document: TrashEntitiesDocument, operationName: 'TrashEntities', variables: { entities: [{ type: 'DOCUMENT', id }] } });
    expect(trash.errors).toBeUndefined();
    expect(documentsTable(store).get(id)!.deletedAt).toBeTruthy();
    expect((await myDrive()).some((item) => item.id === id)).toBe(false);

    const restore = await executeDemoDocument({ document: RestoreEntitiesDocument, operationName: 'RestoreEntities', variables: { entities: [{ type: 'DOCUMENT', id }] } });
    expect(restore.errors).toBeUndefined();
    expect(documentsTable(store).get(id)!.deletedAt).toBeNull();

    const folder = driveFolderId({ ids }, 'alt-website');
    const restoreFolder = await executeDemoDocument({ document: RestoreEntitiesDocument, operationName: 'RestoreEntities', variables: { entities: [{ type: 'PROJECT', id: folder }] } });
    expect(restoreFolder.errors).toBeUndefined();
    expect(documentsTable(store).get(driveDocumentId({ ids }, 'website-texte'))!.deletedAt).toBeNull();

    const remove = await executeDemoDocument({ document: DeleteEntitiesPermanentlyDocument, operationName: 'DeleteEntitiesPermanently', variables: { entities: [{ type: 'PROJECT', id: folder }] } });
    expect(remove.errors).toBeUndefined();
    expect(foldersTable(store).get(folder)).toBeUndefined();
    expect(documentsTable(store).get(driveDocumentId({ ids }, 'website-texte'))).toBeUndefined();
  });

  it('favorites and reorders', async () => {
    const id = driveDocumentId({ ids }, 'messeplanung');
    const set = await executeDemoDocument({ document: SetFavoriteDocument, operationName: 'SetFavorite', variables: { entity: { type: 'DOCUMENT', id }, favorite: true } });
    expect(set.errors).toBeUndefined();
    expect(set.data!.setFavorite.favorite?.entityId).toBe(id);
    const reorder = await executeDemoDocument({ document: ReorderFavoritesDocument, operationName: 'ReorderFavorites', variables: { input: { favorites: [{ type: 'DOCUMENT', id }] } } });
    expect(reorder.errors).toBeUndefined();
    expect(reorder.data!.reorderFavorites[0]!.entityId).toBe(id);
    const starred = await soup({ ...excluded(), favoritesOnly: true });
    expect(starred.some((item) => item.id === id)).toBe(true);
  });

  it('updates share policies', async () => {
    const id = driveDocumentId({ ids }, 'notizen-donautal');
    const share = await executeDemoDocument({
      document: UpdateEntitySharePoliciesDocument,
      operationName: 'UpdateEntitySharePolicies',
      variables: { inputs: [{ entity: { type: 'DOCUMENT', id }, policy: { linkShare: 'TEAM', linkShareAccessLevel: 'COMMENT', teamShareAccessLevel: 'EDIT' } }] },
    });
    expect(share.errors).toBeUndefined();
    expect(documentsTable(store).get(id)!.share).toMatchObject({ linkShare: 'TEAM', linkShareAccessLevel: 'comment', teamShareAccessLevel: 'edit' });
  });
});

describe('Drive (en)', () => {
  beforeAll(() => load('en'));

  it('has the same ids with English names', async () => {
    const id = driveDocumentId({ ids }, 'okr-q1');
    expect(documentsTable(store).get(id)!.name).toBe('Q1 2027 OKRs');
    const items = await myDrive();
    expect(items.some((item) => item.id === id)).toBe(true);
  });
});
