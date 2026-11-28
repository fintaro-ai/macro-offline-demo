import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { test as base, type Page } from '@playwright/test';

/** Pause after every step so the viewer can read the subtitle. */
export const STEP_PAUSE_MS = 800;

export type RecordedStep = {
  index: number;
  title: string;
  /** Milliseconds since the video started (page creation). */
  startMs: number;
  endMs: number;
  /** Path relative to the output folder. */
  screenshot: string;
};

export type StepFn = (title: string, fn: () => Promise<void>) => Promise<void>;

const CURSOR_SCRIPT = `
(() => {
  const install = () => {
    if (document.getElementById('__feature-cursor')) return;
    const cursor = document.createElement('div');
    cursor.id = '__feature-cursor';
    cursor.style.cssText = [
      'position:fixed', 'left:0', 'top:0', 'width:22px', 'height:22px',
      'margin:-11px 0 0 -11px', 'border-radius:50%',
      'background:rgba(255,64,64,0.55)', 'border:2px solid #fff',
      'box-shadow:0 0 6px rgba(0,0,0,0.6)', 'pointer-events:none',
      'z-index:2147483647', 'transition:transform 0.05s linear',
    ].join(';');
    document.documentElement.appendChild(cursor);
    const move = (event) => {
      cursor.style.transform =
        'translate(' + event.clientX + 'px,' + event.clientY + 'px)';
    };
    const press = (down) => () => {
      cursor.style.background = down
        ? 'rgba(255,200,0,0.85)'
        : 'rgba(255,64,64,0.55)';
    };
    window.addEventListener('mousemove', move, true);
    window.addEventListener('mousedown', press(true), true);
    window.addEventListener('mouseup', press(false), true);
  };
  if (document.documentElement) install();
  else document.addEventListener('DOMContentLoaded', install);
  new MutationObserver(install).observe(document, { childList: true });
})();
`;

function slug(text: string): string {
  const base = text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase();
  return base.slice(0, 48) || 'step';
}

type Fixtures = { step: StepFn };

/**
 * `test` with a visible mouse cursor and a `step(title, fn)` fixture.
 *
 * Each step runs `fn`, takes a screenshot, waits {@link STEP_PAUSE_MS} and
 * records its window in steps.json. Timestamps are relative to the moment the
 * page is created, which is when Playwright starts the video recording. The
 * first video frame lags that moment by some tens of milliseconds, so subtitles
 * can appear marginally early. That is acceptable for demos.
 */
export const test = base.extend<Fixtures>({
  page: async ({ context }, use) => {
    await context.addInitScript(CURSOR_SCRIPT);
    const startedAt = Date.now();
    const page = await context.newPage();
    pageStart.set(page, startedAt);
    await use(page);
  },
  step: async ({ page }, use, testInfo) => {
    const outDir = resolve(
      process.env.FEATURE_VIDEO_OUT ?? 'feature-videos/_playwright'
    );
    const stepsDir = join(outDir, 'steps');
    mkdirSync(stepsDir, { recursive: true });
    const startedAt = pageStart.get(page) ?? Date.now();
    const steps: RecordedStep[] = [];

    const step: StepFn = async (title, fn) => {
      const startMs = Date.now() - startedAt;
      await fn();
      const index = steps.length + 1;
      const file = `steps/${String(index).padStart(2, '0')}-${slug(title)}.png`;
      await page.screenshot({ path: join(outDir, file) });
      await page.waitForTimeout(STEP_PAUSE_MS);
      steps.push({
        index,
        title,
        startMs,
        endMs: Date.now() - startedAt,
        screenshot: file,
      });
      writeSteps();
    };

    const writeSteps = () => {
      writeFileSync(
        join(outDir, 'steps.json'),
        `${JSON.stringify({ title: testInfo.title, steps }, null, 2)}\n`
      );
    };

    await use(step);
    writeSteps();
  },
});

const pageStart = new WeakMap<Page, number>();

export { expect } from '@playwright/test';

/** Moves the visible cursor to the element in a few steps, then clicks it. */
export async function clickVisibly(
  page: Page,
  locator: ReturnType<Page['locator']>
): Promise<void> {
  const box = await locator.boundingBox();
  if (box) {
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, {
      steps: 20,
    });
  }
  await locator.click();
}
