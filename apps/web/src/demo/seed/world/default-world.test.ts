/**
 * The default and Fintaro brands keep the world they always had: nothing of
 * the Kira brand's team or its text rewrite reaches them, seeding is
 * deterministic, and opening the Kira world and going back leaves no trace.
 * One file, seeded a few times; never run it with the whole suite.
 *
 *   bunx vitest run --project demo src/demo/seed/world/default-world.test.ts
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { FINTARO_KIT_IDS } from '../../agent/persona/persona';
import type { DemoWorld } from '../../store/types';
import {
  activateWorldPack,
  activateWorldPackById,
  DEFAULT_WORLD_PACK_ID,
  DEMO_PEOPLE,
  DEMO_VIEWER,
  worldPackForKit,
} from '../world';
import { ALPENBLICK_PACK } from './alpenblick';
import { KIRA_PACK } from './kira';

const NOW = new Date('2026-12-09T08:00:00Z');
const seeded: Record<string, string> = {};
let first: DemoWorld;

beforeAll(async () => {
  activateWorldPackById(DEFAULT_WORLD_PACK_ID);
  const seeds = await import('..');
  expect(await seeds.loadDemoSeeds()).toEqual([]);
  first = seeds.seedWorld('de', NOW);
  seeded.first = JSON.stringify(first);
  seeded.second = JSON.stringify(seeds.seedWorld('de', NOW));
  activateWorldPackById(KIRA_PACK.id);
  seeded.kira = JSON.stringify(seeds.seedWorld('de', NOW));
  activateWorldPackById(DEFAULT_WORLD_PACK_ID);
  seeded.back = JSON.stringify(seeds.seedWorld('de', NOW));
}, 180_000);

describe('the default and Fintaro brands', () => {
  it('open the default pack, whatever kit is asked for', () => {
    for (const kit of [undefined, 'default', ...FINTARO_KIT_IDS]) {
      expect(worldPackForKit(kit).id).toBe(DEFAULT_WORLD_PACK_ID);
    }
    activateWorldPack('fintaro');
    expect(DEMO_PEOPLE.map((person) => person.key)).toEqual(
      ALPENBLICK_PACK.people.map((person) => person.key)
    );
    expect(DEMO_VIEWER.key).toBe(ALPENBLICK_PACK.people[0]!.key);
  });

  it('seed the same world every time', () => {
    expect(seeded.second).toBe(seeded.first);
  });

  it('carry nothing of the Kira brand', () => {
    expect(seeded.first).not.toContain('kira.example');
    expect(seeded.first).not.toContain(KIRA_PACK.people[0]!.userId);
    expect(first.session.userId).toBe(ALPENBLICK_PACK.people[0]!.userId);
    expect(seeded.first).toContain('alpenblick.example');
  });

  it('are the same after the Kira world was seeded and left again', () => {
    expect(seeded.kira).not.toBe(seeded.first);
    expect(seeded.back).toBe(seeded.first);
  });
});
