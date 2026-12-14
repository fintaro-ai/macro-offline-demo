// The single-file build answers files next to the page from the package:
// fetch() of a packaged file: URL (the gallery's manifest) and an <img> whose
// src is an absolute file: URL (a gallery shot), with no console error.
// Needs Playwright: NODE_PATH=$(npm root -g) node --test scripts/offline-html/pack.test.mjs
import test from 'node:test';
import { strict as assert } from 'node:assert';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const root = fileURLToPath(new URL('../..', import.meta.url));
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  chromium = undefined;
}

const APP = `
const out = document.getElementById('root');
const manifest = await (await fetch(new URL('./demo-gallery/manifest.json', location.href), { cache: 'no-cache' })).json();
out.dataset.manifest = manifest.shots[0].file;
// As the gallery's Shot renders it: lazy, with an absolute file: src.
const img = document.createElement('img');
img.loading = 'lazy';
img.onload = () => { out.dataset.img = img.naturalWidth > 0 ? 'ok' : 'empty'; };
img.onerror = () => { out.dataset.img = 'error'; };
img.src = new URL('demo-gallery/' + manifest.shots[0].file, location.href).href;
out.append(img);
`;

test('packaged files next to the page load under file://', { skip: !chromium && 'needs Playwright' }, async () => {
  const work = mkdtempSync(join(tmpdir(), 'offline-pack-'));
  try {
    const dist = join(work, 'dist');
    mkdirSync(join(dist, 'demo-gallery'), { recursive: true });
    writeFileSync(join(dist, 'index.html'), '<!doctype html><html><head></head><body><div id="root"></div><script type="module" src="./app.js"></script></body></html>');
    writeFileSync(join(dist, 'app.js'), APP);
    const gallery = join(root, 'apps/web/public/demo-gallery');
    const shot = readdirSync(gallery).find((name) => name.endsWith('.webp'));
    copyFileSync(join(gallery, shot), join(dist, 'demo-gallery', 'shot.webp'));
    writeFileSync(join(dist, 'demo-gallery', 'manifest.json'), JSON.stringify({ version: 1, shots: [{ file: 'shot.webp' }] }));
    const html = join(work, 'out', 'Packed.html');
    mkdirSync(join(work, 'out'));
    execFileSync(process.execPath, [join(root, 'scripts/offline-html/pack.cjs'), dist, html], {
      env: { ...process.env, MACRO_DEPS: process.env.MACRO_DEPS || root },
      stdio: 'pipe',
    });

    const browser = await chromium.launch();
    try {
      const page = await browser.newPage();
      const errors = [];
      page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto(pathToFileURL(html).href + '?demo-tools');
      await page.waitForFunction(() => document.getElementById('root')?.dataset.img, undefined, { timeout: 20_000 });
      const state = await page.evaluate(() => ({ ...document.getElementById('root').dataset, src: document.querySelector('#root img').src }));
      assert.equal(state.manifest, 'shot.webp');
      assert.equal(state.img, 'ok');
      assert.match(state.src, /^blob:/);
      assert.deepEqual(errors, []);
    } finally {
      await browser.close();
    }
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});
