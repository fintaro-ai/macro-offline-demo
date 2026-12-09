import { describe, expect, it, vi } from 'vitest';

// The real mapping loads every block's icons; a file type is its block here.
vi.mock('@core/constant/allBlocks', () => ({
  fileTypeToBlockName: (fileType: string) => fileType,
}));

import { callAgentDmId } from '../handlers/channels-calls-notifications/call-agents';
import {
  driveDocumentId,
  favoriteEntityId,
} from '../seed/storage-drive-projects';
import { DRIVE_FAVORITES } from '../seed/storage-drive-projects/favorites';
import { ids } from '../store/ids';
import type { DemoStore } from '../store/store';
import { agentCallRoute, favoriteRoute } from './open-target';

type Row = Record<string, unknown> & { id: string };

/** A store with only the tables these lookups read. */
function fakeStore(tables: Record<string, Row[]>): DemoStore {
  return {
    table: (name: string) => ({
      get: (id: string) => tables[name]?.find((row) => row.id === id),
      list: (filter?: (row: Row) => boolean) =>
        (tables[name] ?? []).filter((row) => (filter ? filter(row) : true)),
    }),
  } as unknown as DemoStore;
}

describe('favoriteRoute', () => {
  it('opens a Drive item under its own id in its file type’s block', () => {
    const id = driveDocumentId({ ids }, 'angebot-donautal-pdf');
    const store = fakeStore({ documents: [{ id, fileType: 'pdf' }] });
    expect(favoriteRoute(store, 'pdf')).toBe(`/pdf/${id}`);
  });

  it('finds a document another domain seeded under its name', () => {
    const store = fakeStore({
      documents: [
        { id: 'adopted', name: 'Product roadmap 2027', fileType: 'md' },
      ],
    });
    const markdown = DRIVE_FAVORITES.find((seed) => seed.kind === 'markdown');
    expect(markdown?.key).toBe('roadmap-2027');
    expect(favoriteRoute(store, 'markdown')).toBe('/md/adopted');
  });

  it('opens the other kinds by their seeded id', () => {
    const store = fakeStore({});
    const channel = DRIVE_FAVORITES.find((seed) => seed.kind === 'channel')!;
    expect(favoriteRoute(store, 'channel')).toBe(
      `/channel/${favoriteEntityId({ ids }, channel)}`
    );
    const chat = DRIVE_FAVORITES.find((seed) => seed.kind === 'chat')!;
    expect(favoriteRoute(store, 'chat')).toBe(
      `/agent/${ids.uuid('ai:session:pipeline')}`
    );
    expect(favoriteRoute(store, 'chat')).toBe(
      `/agent/${favoriteEntityId({ ids }, chat)}`
    );
    const company = DRIVE_FAVORITES.find(
      (seed) => seed.kind === 'crm-company'
    )!;
    expect(favoriteRoute(store, 'crm-company')).toBe(
      `/company/${favoriteEntityId({ ids }, company)}`
    );
  });

  it('answers nothing for a missing, trashed or unknown item', () => {
    expect(favoriteRoute(fakeStore({}), 'pdf')).toBeUndefined();
    const id = driveDocumentId({ ids }, 'angebot-donautal-pdf');
    expect(
      favoriteRoute(
        fakeStore({ documents: [{ id, fileType: 'pdf', deletedAt: 'x' }] }),
        'pdf'
      )
    ).toBeUndefined();
    expect(favoriteRoute(fakeStore({}), 'no-such-kind')).toBeUndefined();
  });
});

describe('agentCallRoute', () => {
  it('opens the conversation with the brand’s call agent', () => {
    const store = fakeStore({
      users: [
        { id: 'a', isAgent: false, email: 'lena@alpenblick.example' },
        { id: 'b', isAgent: true, email: 'kira@call-agents.demo.invalid' },
      ],
    });
    expect(agentCallRoute(store)).toBe(`/channel/${callAgentDmId('kira')}`);
    expect(agentCallRoute(fakeStore({ users: [] }))).toBeUndefined();
  });
});
