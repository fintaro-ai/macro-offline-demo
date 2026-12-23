/**
 * Seeds a fresh world. Every module in this folder may register seeds
 * (`registerSeed`): add `seed/<domain>.ts`, nothing here needs editing. Seeds
 * run in their registered order (the shared world first, then auth, then the
 * domains by name), so the result does not depend on load order.
 */
import type { DemoModuleFailure } from '../handlers';
import { ids } from '../store/ids';
import type { DemoLocale, DemoWorld } from '../store/types';
import { type DemoSeedContext, runSeeds, seedVersion } from './registry';
import {
  DEMO_COMPANIES,
  DEMO_PACK,
  DEMO_PEOPLE,
  DEMO_TEAM,
  demoPerson,
} from './world';
import {
  createRewriter,
  dedupeStandIns,
  rewriteWorldData,
} from './world/rewrite';

const SEED_MODULES = import.meta.glob(['./*.ts', '!./index.ts']);

const MINUTE_MS = 60 * 1000;

/** Loads every seed module; returns the ones that failed. */
export async function loadDemoSeeds(): Promise<DemoModuleFailure[]> {
  const entries = Object.entries(SEED_MODULES).sort(([a], [b]) =>
    a.localeCompare(b)
  );
  const results = await Promise.allSettled(entries.map(([, load]) => load()));
  return results.flatMap((result, index) =>
    result.status === 'rejected'
      ? [
          {
            module: `seed/${entries[index]?.[0].slice(2)}`,
            error: result.reason,
          },
        ]
      : []
  );
}

/** The world version: saved worlds from other seeds are reseeded. */
export function demoSeedVersion(): number {
  return seedVersion();
}

export function seedWorld(locale: DemoLocale, now: Date): DemoWorld {
  const world: DemoWorld = {
    version: seedVersion(),
    locale,
    seededAt: now.toISOString(),
    session: { signedIn: true, userId: DEMO_PEOPLE[0]?.userId ?? null },
    tables: {},
    kv: {},
  };

  const context: DemoSeedContext = {
    locale,
    now,
    ids,
    people: DEMO_PEOPLE,
    person: demoPerson,
    pack: DEMO_PACK,
    companies: DEMO_COMPANIES,
    team: DEMO_TEAM,
    text: (value) => value[locale],
    at: ({ days = 0, hours = 0, minutes = 0 }) =>
      new Date(
        now.getTime() + ((days * 24 + hours) * 60 + minutes) * MINUTE_MS
      ).toISOString(),
  };

  runSeeds(world, context);
  // A pack with its own cast: the words the seeds wrote for the default
  // cast (names, mailboxes, the organization) become the pack's.
  const rewriter = createRewriter(DEMO_PACK, locale);
  if (rewriter) {
    // Seeds may put shared cast objects (a company's contacts) into the world;
    // the rewrite works in place, so it gets its own copy.
    Object.assign(
      world,
      structuredClone({ tables: world.tables, kv: world.kv })
    );
    rewriteWorldData(rewriter, world);
    dedupeStandIns(
      world,
      new Set(
        [...DEMO_PACK.people, DEMO_PACK.newHire].flatMap((person) => [
          person.userId,
          person.email,
        ])
      )
    );
  }
  return world;
}
