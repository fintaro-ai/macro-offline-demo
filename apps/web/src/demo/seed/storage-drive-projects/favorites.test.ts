/**
 * The seeded favorites: one per kind of item, each resolving to an entity of
 * its type in both languages, and each answered where the app opens it.
 *
 *   bunx vitest run --project demo src/demo/seed/storage-drive-projects
 */
import {
  FavoritesDocument,
  SetFavoriteDocument,
} from '@service-storage/graphql/generated/graphql';
import { beforeAll, describe, expect, it } from 'vitest';
import { executeDemoDocument } from '../../graphql/executor';
import type { DemoGraphqlContext } from '../../graphql/resolvers';
import { findSoupEntity } from '../../graphql/soup/engine';
import { loadDemoDomains } from '../../handlers';
import {
  assetKeyForDocument,
  hasAsset,
  hasRendition,
} from '../../handlers/documents-editors/files/assets';
import { handleDemoRequest } from '../../runtime/router';
import { setDemoStore } from '../../store/current';
import { loadHooks } from '../../store/hooks';
import { ids } from '../../store/ids';
import { DemoStore } from '../../store/store';
import type { DemoLocale } from '../../store/types';
import { loadDemoSeeds, seedWorld } from '..';
import { favoriteEntityId } from '../storage-drive-projects';
import { DRIVE_ITEMS } from './catalog';
import { DRIVE_FAVORITES, type DriveFavoriteKind } from './favorites';

/** Every kind a presenter tests from Favorites, in sidebar order. */
const KINDS: readonly DriveFavoriteKind[] = [
  'word',
  'pdf',
  'excel',
  'spreadsheet',
  'powerpoint',
  'markdown',
  'canvas',
  'image',
  'svg',
  'photoshop',
  'illustrator',
  'figma',
  'video',
  'agent-page',
  'html',
  'contract',
  'code',
  'folder',
  'task-project',
  'database',
  'form',
  'channel',
  'email-thread',
  'call',
  'crm-company',
];

/** The Drive file types each document kind may have. */
const FILE_TYPES: Partial<Record<DriveFavoriteKind, readonly string[]>> = {
  word: ['docx'],
  pdf: ['pdf'],
  excel: ['xlsx'],
  spreadsheet: ['spreadsheet'],
  powerpoint: ['pptx'],
  markdown: ['md'],
  canvas: ['canvas'],
  image: ['png', 'jpg'],
  svg: ['svg'],
  photoshop: ['psd'],
  illustrator: ['ai'],
  figma: ['fig'],
  video: ['mp4'],
  'agent-page': ['artifact'],
  html: ['html'],
  contract: ['pdf'],
  code: ['ts', 'py', 'json'],
};

/** Kinds whose bytes are a shipped or generated file. */
const FILE_BACKED = new Set<DriveFavoriteKind>([
  'word',
  'pdf',
  'excel',
  'powerpoint',
  'image',
  'svg',
  'photoshop',
  'illustrator',
  'figma',
  'video',
  'html',
  'contract',
  'code',
]);

beforeAll(async () => {
  for (const failures of await Promise.all([
    loadDemoSeeds(),
    loadDemoDomains(),
  ])) {
    expect(failures).toEqual([]);
  }
}, 120_000);

it('lists one favorite per kind, each kind once', () => {
  expect(DRIVE_FAVORITES.map((seed) => seed.kind)).toEqual(KINDS);
});

describe.each(['de', 'en'] as const)('favorites (%s)', (locale: DemoLocale) => {
  let store: DemoStore;
  let context: DemoGraphqlContext;

  beforeAll(async () => {
    store = new DemoStore(locale);
    const world = seedWorld(locale, new Date());
    await store.load({
      locale,
      version: world.version,
      seed: () => world,
      hooks: loadHooks(),
    });
    setDemoStore(store);
    context = {
      store,
      viewerId: store.session.userId ?? '',
      locale,
      now: new Date(),
      operationName: undefined,
    };
  }, 120_000);

  const get = (path: string) =>
    handleDemoRequest(new Request(`https://demo.invalid${path}`));

  it('serves exactly the seeded list, in order', async () => {
    const result = await executeDemoDocument({
      document: FavoritesDocument,
      operationName: 'Favorites',
      variables: { filter: null },
    });
    expect(result.errors).toBeUndefined();
    expect(
      result.data!.user.favorites.map((row) => [row.entityType, row.entityId])
    ).toEqual(
      DRIVE_FAVORITES.map((seed) => [
        seed.entityType,
        favoriteEntityId({ ids }, seed),
      ])
    );
  });

  it.each(DRIVE_FAVORITES)('$kind ($key) exists and opens', async (seed) => {
    const id = favoriteEntityId({ ids }, seed);
    if (seed.entityType === 'DATABASE') {
      expect((await get(`/dss/databases/${id}`)).status).toBe(200);
      return;
    }
    if (seed.entityType === 'FORM') {
      expect((await get(`/dss/forms/${id}`)).status).toBe(200);
      return;
    }
    const entity = findSoupEntity(
      { entityType: seed.entityType, entityId: id },
      context
    );
    expect(entity?.id).toBe(id);
    if (seed.entityType !== 'DOCUMENT') return;

    const item = DRIVE_ITEMS.find((candidate) => candidate.key === seed.key);
    expect(item?.trashed).toBeUndefined();
    expect(FILE_TYPES[seed.kind]).toContain(entity?.fileType);
    expect((await get(`/dss/documents/${id}`)).status).toBe(200);
    expect((await get(`/dss/documents/${id}/location_v3`)).status).toBe(200);
    if (FILE_BACKED.has(seed.kind)) {
      expect(hasAsset(seed.key, locale)).toBe(true);
      expect(assetKeyForDocument(id)).toBe(seed.key);
    }
    if (seed.kind === 'word') expect(hasRendition(seed.key, locale)).toBe(true);
    if (seed.kind === 'agent-page') {
      const artifact = await get(`/dss/artifacts/${id}`);
      expect(artifact.status).toBe(200);
      expect((await artifact.json()).current?.number).toBeGreaterThan(0);
    }
  });

  it('toggles a database favorite without a Soup effect', async () => {
    const seed = DRIVE_FAVORITES.find(
      (entry) => entry.entityType === 'DATABASE'
    )!;
    const id = favoriteEntityId({ ids }, seed);
    for (const favorite of [false, true]) {
      const result = await executeDemoDocument({
        document: SetFavoriteDocument,
        operationName: 'SetFavorite',
        variables: { entity: { type: 'DATABASE', id }, favorite },
      });
      expect(result.errors).toBeUndefined();
      const payload = result.data!.setFavorite;
      expect(payload.result).toEqual({
        __typename: 'GraphqlMutationSuccess',
        effects: [],
      });
      expect(payload.favorite?.entityId ?? null).toBe(favorite ? id : null);
    }
  });
});
