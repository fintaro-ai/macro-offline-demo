import { describe, expect, it } from 'vitest';
import type { SoupEntity } from '../graphql/soup/entities';
import type { DemoRow } from '../store/types';
import { affectedEntityIds, soupPatchesFor } from './soup-patches';

const doc = (id: string): SoupEntity => ({
  __typename: 'GraphqlSoupDocument',
  id,
  entityType: 'DOCUMENT',
});

describe('affectedEntityIds', () => {
  it('names each row and the entity it belongs to, once', () => {
    expect(
      affectedEntityIds([
        {
          kind: 'row',
          table: 'tasks',
          op: 'update',
          id: 'a',
          row: { id: 'a' },
        },
        {
          kind: 'row',
          table: 'props',
          op: 'update',
          id: 'p1',
          row: { id: 'p1', entityId: 'a', document_id: 'b' } as DemoRow,
        },
        { kind: 'row', table: 'tasks', op: 'remove', id: 'c' },
        { kind: 'kv', op: 'update', id: 'k', value: 1 },
      ])
    ).toEqual(['a', 'p1', 'b', 'c']);
  });
});

describe('soupPatchesFor', () => {
  it('updates found entities, deletes removed ones, skips the rest', () => {
    const removed = new Map([['gone', 'GraphqlSoupDocument']]);
    expect(soupPatchesFor(['a', 'gone', 'other'], [doc('a')], removed)).toEqual(
      [
        { __typename: 'SoupUpdated', item: doc('a') },
        {
          __typename: 'GraphqlCacheDeletion',
          graphqlTypeName: 'GraphqlSoupDocument',
          entityId: 'gone',
        },
      ]
    );
  });

  it('prefers an update when a removed id was written again', () => {
    const removed = new Map([['a', 'GraphqlSoupDocument']]);
    expect(soupPatchesFor(['a'], [doc('a')], removed)).toEqual([
      { __typename: 'SoupUpdated', item: doc('a') },
    ]);
  });
});
