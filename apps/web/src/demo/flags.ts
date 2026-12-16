/**
 * Feature flag values in demo builds. `defineFlag` (lib/core/constant/featureFlags.ts)
 * asks `demoFlagValue` instead of PostHog, so every flag is decided here:
 *
 * 1. an explicit `VITE_<ENV>=true|false` for this build wins (`.env.demo`, the
 *    dev server's command line);
 * 2. then `DEMO_FLAG_OVERRIDES`, keyed by PostHog key or env name;
 * 3. then the name: `enable-*`, `ENABLE_*`, `USE_*`, `SHOW_*` and `UNIFIED_*`
 *    are on, `disable-*` and `DISABLE_*` off;
 * 4. anything else keeps the flag's own default (`undefined` here).
 *
 * Before all of these, a part of the app the presenter hid in the demo
 * settings (`settings/`) turns its flags off; switching it reloads the page.
 *
 * This module imports only `./tools` and `./settings/choice`, which import
 * no app module: `featureFlags.ts` evaluates it while the analytics module is
 * still loading.
 */

import { bootHidesFlag } from './settings/choice';
import { DEMO_TOOLS } from './tools';

/**
 * Flags the name rule decides wrongly for the demo, keyed by PostHog key
 * (`enable-foo`) or, for env-only flags, by env name (`ENABLE_FOO`). Each says
 * why; the feature-flags report in the demo notes lists every flag.
 */
export const DEMO_FLAG_OVERRIDES: Readonly<Record<string, boolean>> = {
  // The uncached GraphQL path needs no workers or OPFS, works from file://,
  // and the cache would also need server-encoded projections.
  'disable-browser-turso-cache': true,
  // The demo serves one sync transport: a socket per document.
  'sync-via-gateway': false,
  // Cookie mode: the in-page backend ignores credentials, so no token round trip.
  ENABLE_BEARER_TOKEN_AUTH: false,
  // pdf.js scripting leaks its listeners and runs JavaScript embedded in PDFs.
  ENABLE_SCRIPTING: false,
  // Vestigial: the generate callback never completes and Space opens it.
  ENABLE_MARKDOWN_AI_GENERATE: false,
  // A performance experiment, off everywhere until measured: Android keeps
  // hidden dock views mounted. Not a feature to show.
  'enable-mobile-parked-dock-views': false,
  // HTML code mode builds a page's programs on the agent harness; production
  // has it off (on in dev only), so an HTML artifact renders as a plain
  // sandboxed frame, as here. The demo has no build backend.
  'enable-html-code-mode': false,
  // Finance uses the local world and is available on a plain demo link.
  DEMO_FINANCE: true,
  // Product UI changes the demo shows only with `?demo-tools`, so the default
  // demo stays identical to production.
  'enable-booking-quick-wins': DEMO_TOOLS,
  // A channel row's faces before the viewer joins its call: a product change
  // main does not have yet, so the plain demo stays identical to production.
  'enable-channel-room-presence': DEMO_TOOLS,
  // What a colleague has said about being interrupted, beside their name: a
  // product change main does not have yet, so the plain demo stays identical
  // to production.
  'enable-user-availability': DEMO_TOOLS,
  // Upstream UI changes upstream closed unmerged (mail E on the hovered row,
  // the wide Drive New menu, the agent dock beside a wide touch list).
  'enable-upstream-preview-ports': DEMO_TOOLS,
  // Shortcut profiles (another app's keys in Mail or Tasks) are on only in
  // dev builds of production; the plain demo matches its Settings → Shortcuts.
  'enable-hotkey-profiles': DEMO_TOOLS,
  // On in every demo, plain link included, because the demo shows every
  // product: each one in the sidebar, rail and dock, every favorite, one
  // scroll region for pins and sections (README App patches).
  'demo-all-products-nav': true,
  // Recents' icon filter toggle; the section hides while empty.
  'demo-compact-recents': true,
  // SyncLogin's sign-in choice and Settings tab (src/demo/synclogin).
  ENABLE_DEMO_SYNCLOGIN: DEMO_TOOLS,
};

type DemoFlagConfig = {
  key?: string;
  env?: string;
};

const ON_PREFIXES = ['enable-', 'ENABLE_', 'USE_', 'SHOW_', 'UNIFIED_'];
const OFF_PREFIXES = ['disable-', 'DISABLE_'];

function parseBoolean(value: unknown): boolean | undefined {
  if (value === 'true') return true;
  if (value === 'false') return false;
  return undefined;
}

function nameRule(name: string | undefined): boolean | undefined {
  if (!name) return undefined;
  if (ON_PREFIXES.some((prefix) => name.startsWith(prefix))) return true;
  if (OFF_PREFIXES.some((prefix) => name.startsWith(prefix))) return false;
  return undefined;
}

/** The demo's value for a flag, or `undefined` to keep the flag's default. */
export function demoFlagValue(config: DemoFlagConfig): boolean | undefined {
  if (bootHidesFlag(config.key) || bootHidesFlag(config.env)) return false;

  const fromEnv = config.env
    ? parseBoolean(import.meta.env[`VITE_${config.env}`])
    : undefined;
  if (fromEnv !== undefined) return fromEnv;

  for (const name of [config.key, config.env]) {
    if (name && name in DEMO_FLAG_OVERRIDES) return DEMO_FLAG_OVERRIDES[name];
  }

  return nameRule(config.key) ?? nameRule(config.env);
}
