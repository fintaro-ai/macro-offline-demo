/**
 * Seeding is idempotent: the same world comes out on every run, so a reload
 * or `?demo-reset` shows each seeded entity once (one chat session, one
 * favorite of it, one web link) and never adds another.
 *
 *   bunx vitest run --project demo src/demo/seed/storage-drive-projects/idempotency.test.ts
 */
import { beforeAll, expect, it } from 'vitest';
import { ids } from '../../store/ids';
import type { DemoLocale, DemoWorld } from '../../store/types';
import { loadDemoSeeds, seedWorld } from '..';
import { DRIVE_FAVORITES } from './favorites';
import { WEB_LINK_FILE_TYPE } from './web-links';

beforeAll(async () => {
  expect(await loadDemoSeeds()).toEqual([]);
}, 120_000);

/** Row ids per table: what a second seed must not change. */
function tableIds(world: DemoWorld): Record<string, string[]> {
  return Object.fromEntries(
    Object.entries(world.tables).map(([name, rows]) => [
      name,
      Object.keys(rows).sort(),
    ])
  );
}

it.each(['de', 'en'] as const)(
  'seeds the same rows twice, later or in the same instant (%s)',
  (locale: DemoLocale) => {
    const first = seedWorld(locale, new Date('2026-12-09T08:00:00Z'));
    const same = seedWorld(locale, new Date('2026-12-09T08:00:00Z'));
    const later = seedWorld(locale, new Date('2026-12-11T19:45:00Z'));
    expect(tableIds(same)).toEqual(tableIds(first));
    // Some tables (notifications) key rows by the hour they were made in;
    // the ones this change owns must not move with the clock.
    for (const table of ['drive_favorites', 'ai_agent_sessions', 'documents']) {
      expect(tableIds(later)[table]).toEqual(tableIds(first)[table]);
    }
    expect(Object.keys(later.kv).sort()).toEqual(Object.keys(first.kv).sort());
  }
);

it('keeps the ids of the chat session, its favorite and the web links across languages', () => {
  const de = seedWorld('de', new Date('2026-12-09T08:00:00Z'));
  const en = seedWorld('en', new Date('2026-12-09T08:00:00Z'));
  const chatId = ids.uuid('ai:session:pipeline');
  for (const world of [de, en]) {
    expect(Object.keys(world.tables.ai_agent_sessions ?? {})).toContain(chatId);
    const favorites = Object.values(
      (world.tables.drive_favorites ?? {}) as Record<
        string,
        { entityId: string; entityType: string }
      >
    );
    expect(
      favorites.filter(
        (row) => row.entityType === 'AGENT_SESSION' && row.entityId === chatId
      )
    ).toHaveLength(1);
    expect(favorites).toHaveLength(DRIVE_FAVORITES.length);
    const links = Object.values(
      (world.tables.documents ?? {}) as Record<string, { fileType?: string }>
    ).filter((row) => row.fileType === WEB_LINK_FILE_TYPE);
    expect(links).toHaveLength(2);
  }
  expect(tableIds(de).drive_favorites).toEqual(tableIds(en).drive_favorites);
  expect(tableIds(de).ai_agent_sessions).toEqual(
    tableIds(en).ai_agent_sessions
  );
});
