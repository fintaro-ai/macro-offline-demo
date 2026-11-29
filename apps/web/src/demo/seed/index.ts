/**
 * Seeds a fresh world. Seeds register when their module loads, so the
 * import order below is the run order: the shared world first, then each
 * domain. Add a domain's seed module here.
 */
import { ids } from '../store/ids';
import type { DemoLocale, DemoWorld } from '../store/types';
import { type DemoSeedContext, runSeeds } from './registry';
import { DEMO_COMPANIES, DEMO_PEOPLE, DEMO_TEAM } from './world';
import './auth';

/**
 * Bump when any seed changes: saved worlds with another version are
 * reseeded on the next load (the visitor's own changes are dropped).
 */
export const SEED_VERSION = 1;

const MINUTE_MS = 60 * 1000;

export function seedWorld(locale: DemoLocale, now: Date): DemoWorld {
  const world: DemoWorld = {
    version: SEED_VERSION,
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
    companies: DEMO_COMPANIES,
    team: DEMO_TEAM,
    text: (value) => value[locale],
    at: ({ days = 0, hours = 0, minutes = 0 }) =>
      new Date(
        now.getTime() + ((days * 24 + hours) * 60 + minutes) * MINUTE_MS
      ).toISOString(),
  };

  runSeeds(world, context);
  return world;
}
