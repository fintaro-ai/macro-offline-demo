# Feature videos

One command turns a Playwright demo spec into a narrated mp4, per-step
screenshots, `steps.json` and a Playwright trace. It needs no backend, no login
and no Nix: it starts the web app with `vite` (no wasm prepare step) and records
Chromium.

```sh
cd apps/web
bun run feature-video tests/e2e/feature/overview.feature.ts [--title "Titelkarte"]
```

Output goes to `apps/web/feature-videos/<spec-name>/` (gitignored):

| File | Contents |
| --- | --- |
| `video.mp4` | H.264, 1280x720: 2 s title card, then the recording with one subtitle per step |
| `video.webm` | Raw Playwright recording |
| `steps/NN-<title>.png` | One screenshot per step |
| `steps.json` | `{ title, steps: [{ index, title, startMs, endMs, screenshot }] }` |
| `subtitles.srt` | Subtitles used for the mp4 |
| `trace.zip` | Playwright trace (`bunx playwright show-trace`) |

Requirements: `bun install`, Playwright Chromium (`bunx playwright install
chromium`, no sudo) and `ffmpeg` with `libx264`, `libass` and `drawtext`.
Optional environment: `FEATURE_VIDEO_PORT` (default 3187) for the dev server,
`FEATURE_VIDEO_REUSE_SERVER=true` to reuse a server already on that port,
`PLAYWRIGHT_BROWSERS_PATH` for a shared browser cache.

## Writing a demo spec

Name the file `*.feature.ts` in `tests/e2e/feature/` (the upstream
`playwright.config.ts` does not match it) and import from `./feature-video`:

```ts
import { expect, test } from './feature-video';

test('Titel der Vorführung', async ({ page, step }) => {
  await step('Seite öffnen', async () => {
    await page.goto('/');
  });
});
```

- `step(title, fn)` runs `fn`, takes a screenshot, waits 800 ms and records the
  step. Titles may contain umlauts.
- A visible red mouse cursor is injected into every page. `clickVisibly(page,
  locator)` moves it to the element before clicking.
- Stub backend calls with `page.route` (see `tests/e2e/helpers/graphql-stub.ts`);
  most existing specs need `LOCAL_E2E` and a stack and cannot run here.
- `startMs`/`endMs` are relative to page creation, which is when Playwright
  starts recording. The first frame lags that by tens of milliseconds, so a
  subtitle can appear marginally early.

The overlay config is `apps/web/playwright.feature.config.ts` (video, trace and
screenshots on, 1280x720, `de-DE`, one worker).
