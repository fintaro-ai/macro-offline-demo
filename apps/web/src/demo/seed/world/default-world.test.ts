/**
 * The default and Fintaro brands keep the world they always had: not a word
 * of it changes, nothing of the Kira brand's team or its text rewrite reaches
 * them, seeding is deterministic, and opening the Kira world and going back
 * leaves no trace.
 * One file, seeded a few times; never run it with the whole suite.
 *
 *   bunx vitest run --project demo src/demo/seed/world/default-world.test.ts
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FINTARO_KIT_IDS } from '../../agent/persona/persona';
import { hashString } from '../../runtime/timing';
import type { DemoLocale, DemoWorld } from '../../store/types';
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
/**
 * The default world as a number per language. A seed wording meant for the
 * Kira world alone belongs into `rewrite.ts` or `seed/kira-day`; these change
 * only when the default world is meant to change.
 */
const DEFAULT_WORLD: Record<DemoLocale, number> = {
  de: 3_855_652_464,
  en: 3_086_459_442,
};
const DEFAULT_DOCUMENTS = 2_786_915_896;
/** The document bodies are not in the tables; the last one is Kira's own. */
const DOCUMENTS = import.meta.glob<{ default: Record<DemoLocale, string> }>(
  [
    '../documents-editors/content/*.ts',
    '!../documents-editors/content/anleitung-kaffeemuehle.ts',
  ],
  { eager: true }
);
const seeded: Record<string, string> = {};
let first: DemoWorld;
let english: DemoWorld;

/** The versions of the seeds count what the other worlds changed, too. */
const fingerprint = (world: DemoWorld) =>
  hashString(JSON.stringify({ ...world, version: 0 }));

beforeAll(async () => {
  // Whole days of the seeds start at the local midnight.
  vi.stubEnv('TZ', 'UTC');
  activateWorldPackById(DEFAULT_WORLD_PACK_ID);
  const seeds = await import('..');
  expect(await seeds.loadDemoSeeds()).toEqual([]);
  first = seeds.seedWorld('de', NOW);
  seeded.first = JSON.stringify(first);
  english = seeds.seedWorld('en', NOW);
  seeded.second = JSON.stringify(seeds.seedWorld('de', NOW));
  activateWorldPackById(KIRA_PACK.id);
  seeded.kira = JSON.stringify(seeds.seedWorld('de', NOW));
  activateWorldPackById(DEFAULT_WORLD_PACK_ID);
  seeded.back = JSON.stringify(seeds.seedWorld('de', NOW));
}, 180_000);

afterAll(() => {
  vi.unstubAllEnvs();
});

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

  it('keep every word of their world and its documents', () => {
    expect({ de: fingerprint(first), en: fingerprint(english) }).toEqual(
      DEFAULT_WORLD
    );
    const bodies = Object.values(DOCUMENTS).map((module) => module.default);
    expect(bodies.length).toBeGreaterThan(10);
    expect(hashString(JSON.stringify(bodies))).toBe(DEFAULT_DOCUMENTS);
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
