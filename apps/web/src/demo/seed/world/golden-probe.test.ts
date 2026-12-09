import { writeFileSync } from 'node:fs';
import { beforeAll, expect, it } from 'vitest';
import { hashString } from '../../runtime/timing';
import { loadDemoSeeds, seedWorld } from '..';

beforeAll(async () => {
  expect(await loadDemoSeeds()).toEqual([]);
}, 120_000);

it('probe', () => {
  const now = new Date('2026-12-09T08:00:00Z');
  const out: Record<string, unknown> = {};
  for (const locale of ['de', 'en'] as const) {
    const w = seedWorld(locale, now);
    const per: Record<string, number> = {};
    for (const [k, v] of Object.entries(w.tables)) per[`t:${k}`] = hashString(JSON.stringify(v));
    for (const [k, v] of Object.entries(w.kv)) per[`kv:${k}`] = hashString(JSON.stringify(v));
    per.session = hashString(JSON.stringify(w.session));
    out[locale] = per;
  }
  writeFileSync(process.env.GOLDEN_OUT!, JSON.stringify(out));
});
