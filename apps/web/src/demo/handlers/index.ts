/**
 * Loads the demo's request handlers. Each domain lives in
 * `handlers/<domain>/index.ts` and registers its routes, GraphQL resolvers,
 * Soup entities and socket frames when it loads: add a folder, nothing here
 * needs editing. A domain that fails to load is reported and skipped.
 */
import '../graphql/http';
import '../graphql/soup/rest';

export type DemoModuleFailure = { module: string; error: unknown };

/**
 * A domain may export `loadParts()`: modules it loads only in some builds
 * (the workspace shell's areas). It runs right after the domain loads, so
 * their routes are registered before the demo answers any request.
 */
type DomainModule = { loadParts?: () => Promise<unknown> };

const DOMAINS = import.meta.glob<DomainModule>('./*/index.ts');

/** Loads every domain, in folder order; returns the ones that failed. */
export async function loadDemoDomains(): Promise<DemoModuleFailure[]> {
  const entries = Object.entries(DOMAINS).sort(([a], [b]) =>
    a.localeCompare(b)
  );
  const results = await Promise.allSettled(
    entries.map(async ([, load]) => {
      const domain = await load();
      await domain.loadParts?.();
    })
  );
  return results.flatMap((result, index) =>
    result.status === 'rejected'
      ? [
          {
            module: `handlers/${entries[index]?.[0].slice(2)}`,
            error: result.reason,
          },
        ]
      : []
  );
}
