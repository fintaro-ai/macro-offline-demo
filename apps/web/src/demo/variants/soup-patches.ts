/**
 * Which Soup rows writes from another document changed, as the server's
 * `soupUpdates` push would name them: `SoupUpdated` with the entity as Soup
 * lists it now, or `GraphqlCacheDeletion` for an entity that is gone. The
 * app's normalized GraphQL cache only follows such patches; refetching the
 * TanStack queries alone would leave its lists as they were.
 *
 * Pure apart from reading the store through the registered Soup mappers, and
 * free of app modules, so a frame can load it before the app.
 */
import type { DemoGraphqlContext } from '../graphql/resolvers';
import { type SoupEntity, soupEntityMappers } from '../graphql/soup/entities';
import type { WorldBridgeChange } from '../runtime/world-bridge';
import type { DemoStore } from '../store/store';

export type SoupPatch =
  | { __typename: 'SoupUpdated'; item: SoupEntity }
  | {
      __typename: 'GraphqlCacheDeletion';
      graphqlTypeName: string;
      entityId: string;
    };

/** Row fields that name the entity a row belongs to. */
const ENTITY_FIELDS = [
  'entityId',
  'entity_id',
  'documentId',
  'document_id',
  'taskId',
  'task_id',
] as const;

/**
 * The ids of the entities a list of writes may have changed: each row's own
 * id (documents, tasks, property rows are keyed by entity) and the entity a
 * row names. Key-value writes change no entity.
 */
export function affectedEntityIds(
  changes: readonly WorldBridgeChange[]
): string[] {
  const ids = new Set<string>();
  for (const change of changes) {
    if (change.kind !== 'row') continue;
    ids.add(change.id);
    const row = change.row as Record<string, unknown> | undefined;
    if (!row) continue;
    for (const field of ENTITY_FIELDS) {
      const value = row[field];
      if (typeof value === 'string' && value) ids.add(value);
    }
  }
  return [...ids];
}

function contextOf(store: DemoStore): DemoGraphqlContext {
  return {
    store,
    viewerId: store.session.userId ?? '',
    locale: store.locale,
    now: new Date(),
    operationName: undefined,
  } as DemoGraphqlContext;
}

/** The Soup entities with these ids, as every registered mapper lists them. */
export function findSoupEntities(
  store: DemoStore,
  ids: readonly string[]
): SoupEntity[] {
  if (ids.length === 0) return [];
  const wanted = new Set(ids);
  const context = contextOf(store);
  const found = new Map<string, SoupEntity>();
  for (const mapper of soupEntityMappers()) {
    for (const entity of mapper.list(context)) {
      if (wanted.has(entity.id) && !found.has(entity.id))
        found.set(entity.id, entity);
    }
  }
  return [...found.values()];
}

/** The GraphQL type name of every Soup entity there is, by id. */
export function soupTypes(store: DemoStore): Map<string, string> {
  const context = contextOf(store);
  const types = new Map<string, string>();
  for (const mapper of soupEntityMappers()) {
    for (const { id, __typename } of mapper.list(context)) {
      if (!types.has(id)) types.set(id, __typename);
    }
  }
  return types;
}

/**
 * The patches for the affected ids: an entity still found is updated, one
 * that was found before its row was removed (`removed`, id to GraphQL type
 * name) and is gone now is deleted. Other ids are not Soup entities.
 */
export function soupPatchesFor(
  ids: readonly string[],
  found: readonly SoupEntity[],
  removed: ReadonlyMap<string, string>
): SoupPatch[] {
  const byId = new Map(found.map((entity) => [entity.id, entity]));
  const patches: SoupPatch[] = [];
  for (const id of ids) {
    const entity = byId.get(id);
    if (entity) {
      patches.push({ __typename: 'SoupUpdated', item: entity });
      continue;
    }
    const typename = removed.get(id);
    if (typename) {
      patches.push({
        __typename: 'GraphqlCacheDeletion',
        graphqlTypeName: typename,
        entityId: id,
      });
    }
  }
  return patches;
}

/**
 * Remembers the GraphQL type of an entity whose row another document
 * removes, read just before the removal is applied, so the refresh can
 * name the deletion.
 */
export function createRemovalRecorder(store: DemoStore) {
  const removed = new Map<string, string>();
  return {
    beforeApply(change: WorldBridgeChange): void {
      if (change.kind !== 'row' || change.op !== 'remove') return;
      const [entity] = findSoupEntities(store, [change.id]);
      if (entity) removed.set(entity.id, entity.__typename);
    },
    /** The removals recorded since the last call. */
    take(): Map<string, string> {
      const taken = new Map(removed);
      removed.clear();
      return taken;
    },
  };
}
