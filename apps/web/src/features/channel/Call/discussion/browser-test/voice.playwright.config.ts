import { fileURLToPath } from 'node:url';
import { defineConfig } from '@playwright/test';

const PORT = process.env.CALL_VOICE_TEST_PORT ?? '13074';
export default defineConfig({
  testDir: fileURLToPath(new URL('.', import.meta.url)),
  testMatch: 'voice.browser.e2e.ts',
  workers: 1,
  timeout: 300_000,
  use: {
    baseURL: `http://localhost:${PORT}`,
    actionTimeout: 15_000,
    launchOptions: {
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    },
  },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1280, height: 860 } } },
    {
      name: 'phone',
      use: { viewport: { width: 390, height: 844 }, hasTouch: true },
    },
  ],
  webServer: {
    command: `VITE_ENABLE_SPEAKING_CALL_PARTICIPANT=true MACRO_DEV_HTTPS=false bunx vite --config src/features/channel/Call/discussion/browser-test/overlay.vite.config.ts --port ${PORT} --strictPort`,
    cwd: fileURLToPath(new URL('../../../../../../', import.meta.url)),
    url: `http://localhost:${PORT}/app/`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
