import { hashString } from '../runtime/timing';
import type { DemoIds } from '../store/ids';
import type { DemoLocale, DemoWorld } from '../store/types';
import type {
  DemoCompany,
  DemoPerson,
  DemoTeam,
  DemoText,
  DemoWorldPack,
} from './world';

export type DemoSeedContext = {
  locale: DemoLocale;
  now: Date;
  ids: DemoIds;
  /** The active cast's people; `people[0]` is the signed-in user. */
  people: readonly DemoPerson[];
  /** The person a seed key means; a key without a person of its own resolves to its stand-in. */
  person(key: string): DemoPerson | undefined;
  /** The active world pack (the default cast, or a brand's own). */
  pack: DemoWorldPack;
  companies: readonly DemoCompany[];
  team: DemoTeam;
  /** The locale's half of a `{ de, en }` text. */
  text(value: DemoText): string;
  /** An ISO timestamp relative to the demo's now, e.g. `at({ days: -2, hours: 3 })`. */
  at(offset: { days?: number; hours?: number; minutes?: number }): string;
};

/**
 * Writes one domain's rows into a fresh world. Seeds run once per locale and
 * must be deterministic: ids from `ctx.ids.uuid('<domain>:<key>')`, times
 * from `ctx.at(…)`, text from `ctx.text({ de, en })`.
 */
export type DemoSeed = (world: DemoWorld, ctx: DemoSeedContext) => void;

export type DemoSeedOptions = {
  /**
   * Seeds run by `order`, then by domain name. The shared world is 0 and the
   * auth domain (users, team) 10; domains default to 100.
   */
  order?: number;
  /**
   * Bump it when the seed's output changes: saved worlds made by another
   * version are reseeded on the next load (the visitor's changes are lost).
   */
  version?: number;
};

type RegisteredSeed = {
  domain: string;
  seed: DemoSeed;
  order: number;
  version: number;
};

const SEEDS: RegisteredSeed[] = [];

/** Bumped when the core world format changes; every world is reseeded. */
const CORE_SEED_VERSION = 2;

export function registerSeed(
  domain: string,
  seed: DemoSeed,
  options: DemoSeedOptions = {}
): void {
  if (SEEDS.some((entry) => entry.domain === domain)) {
    throw new Error(`[demo] seed "${domain}" is registered twice`);
  }
  SEEDS.push({
    domain,
    seed,
    order: options.order ?? 100,
    version: options.version ?? 1,
  });
}

function ordered(): RegisteredSeed[] {
  return [...SEEDS].sort(
    (a, b) => a.order - b.order || a.domain.localeCompare(b.domain)
  );
}

export function runSeeds(world: DemoWorld, ctx: DemoSeedContext): void {
  for (const { domain, seed } of ordered()) {
    try {
      seed(world, ctx);
    } catch (error) {
      console.error(`[demo] seed "${domain}" failed`, error);
    }
  }
}

/** Changes whenever a seed is added, removed or bumps its version. */
export function seedVersion(): number {
  const parts = ordered().map(({ domain, version }) => `${domain}@${version}`);
  return hashString(`${CORE_SEED_VERSION}|${parts.join('|')}`);
}

export function registeredSeedDomains(): string[] {
  return ordered().map((entry) => entry.domain);
}
