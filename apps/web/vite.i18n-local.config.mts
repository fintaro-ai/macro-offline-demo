import { defineConfig, mergeConfig, type UserConfig } from 'vite';
import { createAppViteConfig } from './vite.base.ts';

// The app's config with its own dependency cache, so this server and the
// other dev server of the worktree do not invalidate each other's.
export default defineConfig(async (env) => {
  const base = createAppViteConfig();
  const resolved = (typeof base === 'function' ? await base(env) : base) as UserConfig;
  return mergeConfig(resolved, {
    cacheDir: '/tmp/claude-0/-home-user/5eeab463-abc6-5eee-b895-7774d0289dc7/scratchpad/i18n-work/vite-cache',
  });
});
