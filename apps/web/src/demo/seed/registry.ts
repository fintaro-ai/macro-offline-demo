import type { DemoIds } from '../store/ids';
import type { DemoLocale, DemoWorld } from '../store/types';
import type {
  DemoCompany,
  DemoPerson,
  DemoTeam,
  DemoText,
} from './world';

export type DemoSeedContext = {
  locale: DemoLocale;
  now: Date;
  ids: DemoIds;
  /** The twelve Alpenblick people; `people[0]` is the signed-in user. */
  people: readonly DemoPerson[];
  companies: readonly DemoCompany[];
  team: DemoTeam;
  /** The locale's half of a `{ de, en }` text. */
  text(value: DemoText): string;
  /** An ISO timestamp relative to the demo's now, e.g. `at({ days: -2, hours: 3 })`. */
  at(offset: { days?: number; hours?: number; minutes?: number }): string;
};

/**
 * Writes one domain's rows into a fresh world. Seeds run once per locale, in
 * registration order (`seed/index.ts` imports them in a fixed order), and
 * must be deterministic: ids from `ctx.ids.uuid`, times from `ctx.at`.
 */
export type DemoSeed = (world: DemoWorld, ctx: DemoSeedContext) => void;

const SEEDS: { domain: string; seed: DemoSeed }[] = [];

export function registerSeed(domain: string, seed: DemoSeed): void {
  if (SEEDS.some((entry) => entry.domain === domain)) {
    throw new Error(`[demo] seed "${domain}" is registered twice`);
  }
  SEEDS.push({ domain, seed });
}

export function runSeeds(world: DemoWorld, ctx: DemoSeedContext): void {
  for (const { domain, seed } of SEEDS) {
    try {
      seed(world, ctx);
    } catch (error) {
      console.error(`[demo] seed "${domain}" failed`, error);
    }
  }
}

export function registeredSeedDomains(): string[] {
  return SEEDS.map((entry) => entry.domain);
}
