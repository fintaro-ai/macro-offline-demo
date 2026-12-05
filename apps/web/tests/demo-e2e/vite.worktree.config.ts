/**
 * The dev server's config for a git worktree whose `node_modules` is linked
 * to the main checkout: Vite serves a linked package's files (the fonts) only
 * from folders it is allowed to read, and answers 403 otherwise, which every
 * page then logs as a console error. This adds the checkout the links point to.
 *
 *   cd apps/web
 *   VITE_DEMO_MODE=true VITE_DISABLE_BROWSER_TURSO_CACHE=true MACRO_DEV_HTTPS=false \
 *     bunx vite -c tests/demo-e2e/vite.worktree.config.ts --port 3005 --strictPort
 *
 * Set `DEMO_E2E_FS_ALLOW` to a comma-separated list of other folders.
 */
import { realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { mergeConfig, type UserConfigFnObject } from 'vite';
import base from '../../vite.config';

/** The dev server is started from `apps/web`. */
const WEB_ROOT = process.cwd();

/** The folder a linked `node_modules` points into. */
function linkedRoot(): string[] {
  try {
    return [
      resolve(
        realpathSync(resolve(WEB_ROOT, '../../node_modules/.bin')),
        '../..'
      ),
    ];
  } catch {
    return [];
  }
}

export default (async (env) => {
  const resolved = typeof base === 'function' ? await base(env) : await base;
  return mergeConfig(resolved, {
    server: {
      fs: {
        allow: [
          ...linkedRoot(),
          ...(process.env.DEMO_E2E_FS_ALLOW?.split(',').filter(Boolean) ?? []),
        ],
      },
    },
  });
}) as UserConfigFnObject;
