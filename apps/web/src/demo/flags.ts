/**
 * Feature flag values in demo builds. `defineFlag` (lib/core/constant/featureFlags.ts)
 * asks `demoFlagValue` first, so every flag is decided here without PostHog:
 *
 * 1. an explicit `VITE_<ENV>=true|false` for this build wins (`.env.demo`);
 * 2. then `DEMO_FLAG_OVERRIDES`, keyed by PostHog key or env name;
 * 3. then the name: `enable-*` / `ENABLE_*` is on, `disable-*` / `DISABLE_*` off;
 * 4. anything else keeps the flag's own default (`undefined` here).
 */

/**
 * Flags the prefix rule decides wrongly for the demo. Key by the PostHog key
 * (`enable-foo`) or, for env-only flags, the env name (`ENABLE_FOO`); say why.
 */
export const DEMO_FLAG_OVERRIDES: Readonly<Record<string, boolean>> = {
  // The demo needs the uncached GraphQL path: no workers, no OPFS, and it
  // works from file://. The cache would also need server-encoded projections.
  'disable-browser-turso-cache': true,
  // pdf.js scripting leaks its event listeners (see featureFlags.ts).
  ENABLE_SCRIPTING: false,
};

type DemoFlagConfig = {
  key?: string;
  env?: string;
};

function parseBoolean(value: unknown): boolean | undefined {
  if (value === 'true') return true;
  if (value === 'false') return false;
  return undefined;
}

function prefixValue(name: string | undefined): boolean | undefined {
  if (!name) return undefined;
  if (name.startsWith('enable-') || name.startsWith('ENABLE_')) return true;
  if (name.startsWith('disable-') || name.startsWith('DISABLE_')) return false;
  return undefined;
}

/** The demo's value for a flag, or `undefined` to keep the flag's default. */
export function demoFlagValue(config: DemoFlagConfig): boolean | undefined {
  const fromEnv = config.env
    ? parseBoolean(import.meta.env[`VITE_${config.env}`])
    : undefined;
  if (fromEnv !== undefined) return fromEnv;

  for (const name of [config.key, config.env]) {
    if (name && name in DEMO_FLAG_OVERRIDES) return DEMO_FLAG_OVERRIDES[name];
  }

  return prefixValue(config.key) ?? prefixValue(config.env);
}
