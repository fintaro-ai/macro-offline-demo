import { describe, expect, it } from 'vitest';
import { leadHuntIds } from './ids';

describe('leadHuntIds', () => {
  it('is deterministic and stable across calls', () => {
    expect(leadHuntIds.draft(3)).toBe(leadHuntIds.draft(3));
    expect(leadHuntIds.file).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('gives every thing and every lead its own id', () => {
    const all = [
      leadHuntIds.file,
      leadHuntIds.session,
      leadHuntIds.database,
      leadHuntIds.table,
      ...[1, 2, 3, 4, 5, 6].flatMap((n) => [
        leadHuntIds.thread(n),
        leadHuntIds.draft(n),
        leadHuntIds.row(n),
      ]),
    ];
    expect(new Set(all).size).toBe(all.length);
  });
});
