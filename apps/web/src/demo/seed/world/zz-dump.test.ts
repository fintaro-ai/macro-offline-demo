import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { activateWorldPackById } from '../world';

const OUT = '/tmp/claude-0/-home-user/5eeab463-abc6-5eee-b895-7774d0289dc7/scratchpad';
it('dump', async () => {
  activateWorldPackById('kira');
  const seeds = await import('..');
  await seeds.loadDemoSeeds();
  const NOW = new Date('2026-12-09T08:00:00Z');
  for (const l of ['de', 'en'] as const) {
    writeFileSync(`${OUT}/kira-${l}.json`, JSON.stringify(seeds.seedWorld(l, NOW), null, 1));
  }
}, 180_000);
