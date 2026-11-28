import { resolve } from 'node:path';

import { defineConfig, devices } from '@playwright/test';

/**
 * Overlay config for feature videos (`bun run feature-video <spec>`, see
 * tests/e2e/feature/README.md). Separate from playwright.config.ts so the
 * upstream e2e setup stays untouched. No backend, no login, no Nix: it serves
 * the web app with `vite` (no wasm prepare step) and the demo specs stub or
 * skip everything behind it.
 */
const port = process.env.FEATURE_VIDEO_PORT ?? '3187';
const outDir = resolve(
  process.env.FEATURE_VIDEO_OUT ?? 'feature-videos/_playwright'
);

export default defineConfig({
  testDir: './tests/e2e/feature',
  // Demo specs end in `.feature.ts`, so the upstream config never picks them up.
  testMatch: '**/*.feature.ts',
  outputDir: resolve(outDir, 'playwright'),
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: false,
  reporter: 'list',
  timeout: 120_000,
  use: {
    baseURL: `http://localhost:${port}/app`,
    viewport: { width: 1280, height: 720 },
    locale: 'de-DE',
    timezoneId: 'Europe/Berlin',
    video: { mode: 'on', size: { width: 1280, height: 720 } },
    trace: 'on',
    screenshot: 'on',
  },
  projects: [
    {
      name: 'feature-video',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1280, height: 720 },
        locale: 'de-DE',
      },
    },
  ],
  webServer: {
    command: `MACRO_DEV_HTTPS=false PORT=${port} bun run dev:server`,
    url: `http://localhost:${port}/app`,
    reuseExistingServer: process.env.FEATURE_VIDEO_REUSE_SERVER === 'true',
    timeout: 120_000,
  },
});
