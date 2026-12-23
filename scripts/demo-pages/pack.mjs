#!/usr/bin/env node
// Turns a relative-base demo build into a folder a static host can publish
// (GitHub Pages, any web server, a sub-folder of one). See docs/demo/HOSTING.md.
//
//   (cd apps/web && bun run demo:pages:build)   # relative base, VITE_DEMO_PAGES=true
//   node scripts/demo-pages/pack.mjs apps/web/dist site \
//     [--base-path=/macro-offline-demo/] [--models=<models folder>] \
//     [--models-url=./models/] [--source-url=<where the source is offered>] \
//     [--no-videos] [--add=<folder on the site>=<local folder>]
//
// It copies the build without source maps, adds `.nojekyll` and a `404.html`
// that returns to the app, optionally adds the local AI's model folder and
// other sites that share the address (`--add`, repeatable), and fails when the result breaks a GitHub Pages limit or the page still holds a
// root-absolute URL. `<site>.report.json` records what was published.
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

/** GitHub's limits: one file (git), a published site, both in decimal bytes. */
const MAX_FILE_BYTES = 100_000_000;
const MAX_SITE_BYTES = 1_000_000_000;
const MODELS_META = 'macro-demo-models';

const args = process.argv.slice(2);
const positional = args.filter((arg) => !arg.startsWith('--'));
const flag = (name) => args.includes(`--${name}`);
const option = (name) =>
  args.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);

const dist = resolve(positional[0] ?? '');
const site = resolve(positional[1] ?? '');
if (positional.length < 2 || !existsSync(join(dist, 'index.html'))) {
  console.error(
    'Usage: node pack.mjs DIST SITE [--base-path=/folder/] [--models=DIR] [--models-url=./models/] [--source-url=URL] [--no-videos] [--add=NAME=DIR]'
  );
  process.exit(1);
}
if (site === dist || dist.startsWith(site + sep)) {
  console.error('SITE must not be DIST or hold it: it is emptied first.');
  process.exit(1);
}

const problems = [];

function filesOf(root) {
  const found = [];
  const walk = (folder) => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const path = join(folder, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.isFile()) found.push(path);
    }
  };
  walk(root);
  return found;
}

function copy(from, to) {
  mkdirSync(dirname(to), { recursive: true });
  copyFileSync(from, to);
}

// 1. The build, without source maps (and, on request, the tutorial videos:
// 129 MB the demo plays only from the help menu's video tutorials).
rmSync(site, { recursive: true, force: true });
mkdirSync(site, { recursive: true });
const skipVideos = flag('no-videos');
for (const file of filesOf(dist)) {
  const path = relative(dist, file).split(sep).join('/');
  if (path.endsWith('.map')) continue;
  if (skipVideos && path.startsWith('web-hosted/')) continue;
  copy(file, join(site, path));
}

// 2. The page: every URL relative, and the model folder's address if hosted.
const modelsDir = option('models');
const modelsUrl = option('models-url') ?? (modelsDir ? './models/' : undefined);
const indexPath = join(site, 'index.html');
let html = readFileSync(indexPath, 'utf8');
if (modelsUrl) {
  if (/^[a-z][a-z0-9+.-]*:|^\/\//i.test(modelsUrl))
    problems.push(
      `--models-url must be a path on the site (got ${modelsUrl}): the demo page loads nothing from another host`
    );
  const meta = `<meta name="${MODELS_META}" content="${modelsUrl.replace(/"/g, '&quot;')}" />`;
  const existing = new RegExp(`<meta name="${MODELS_META}"[^>]*>`);
  html = existing.test(html)
    ? html.replace(existing, meta)
    : html.replace(/<meta charset="utf-8" \/>/, (charset) => `${charset}\n    ${meta}`);
  if (!html.includes(meta)) problems.push('index.html has no <meta charset> to put the model address after');
}
writeFileSync(indexPath, html);

for (const page of readdirSync(site).filter((name) => name.endsWith('.html'))) {
  const text = readFileSync(join(site, page), 'utf8');
  const absolute = [
    ...text.matchAll(/\s(?:href|src)="(\/(?!\/)[^"]*)"/g),
  ].map((match) => match[1]);
  if (absolute.length)
    problems.push(
      `${page} holds root-absolute URLs (build with VITE_DEMO_BASE=./): ${[...new Set(absolute)].slice(0, 5).join(', ')}`
    );
}

// 3. GitHub Pages: no Jekyll pass (it would drop files that start with `_`),
// and a 404 page that turns a web path (`…/app/settings/billing`, a reload on
// a copied web link) into the app's hash route.
writeFileSync(join(site, '.nojekyll'), '');
const basePath = option('base-path');
const base = basePath ? `/${basePath.replace(/^\/+|\/+$/g, '')}/`.replace('//', '/') : '';
const here = dirname(fileURLToPath(import.meta.url));
writeFileSync(
  join(site, '404.html'),
  readFileSync(join(here, '404.html'), 'utf8').replace(
    "'__DEMO_BASE_PATH__'",
    JSON.stringify(base)
  )
);

// 4. Licence and where the source is offered (AGPL-3.0, section 13).
const license = resolve(here, '../../LICENSE.txt');
if (existsSync(license)) copy(license, join(site, 'LICENSE.txt'));
const sourceUrl = option('source-url');
if (sourceUrl)
  writeFileSync(
    join(site, 'SOURCE.txt'),
    `This site is free software under the GNU Affero General Public License, version 3 (LICENSE.txt).\nIts complete corresponding source is offered at:\n${sourceUrl}\n`
  );

// 5. The local AI's models: files `fetch-model.ts` wrote, never committed.
let models;
if (modelsDir) {
  const from = resolve(modelsDir);
  const manifestPath = join(from, 'manifest.json');
  if (!existsSync(manifestPath)) {
    problems.push(`${modelsDir} has no manifest.json (run apps/web/src/demo/ai/scripts/fetch-model.ts)`);
  } else {
    const target = join(site, modelsUrl.replace(/^\.?\/+|\/+$/g, ''));
    for (const file of filesOf(from)) copy(file, join(target, relative(from, file)));
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    models = (manifest.models ?? []).map((model) => ({
      id: model.id,
      files: model.files.length,
      bytes: model.files.reduce((sum, file) => sum + Math.max(0, file.size), 0),
    }));
  }
}

// 6. Other static sites below the same address, such as `firmenspiel/`: a
// publish replaces the whole branch, so a folder that is not packed is gone.
const added = [];
for (const arg of args.filter((entry) => entry.startsWith('--add='))) {
  const [, name, from] = /^--add=([^=]*)=(.+)$/.exec(arg) ?? [];
  if (!name || !/^[a-z0-9][a-z0-9._-]*$/i.test(name)) {
    problems.push(`${arg} must read --add=NAME=DIR, NAME being one folder name`);
  } else if (!existsSync(join(resolve(from), 'index.html'))) {
    problems.push(`--add=${name}: ${from} has no index.html`);
  } else if (existsSync(join(site, name))) {
    problems.push(`--add=${name}: the demo already has a folder of that name`);
  } else {
    for (const file of filesOf(resolve(from))) copy(file, join(site, name, relative(resolve(from), file)));
    added.push(name);
  }
}

// 7. The limits.
const published = filesOf(site).map((file) => ({
  path: relative(site, file).split(sep).join('/'),
  bytes: statSync(file).size,
}));
const total = published.reduce((sum, file) => sum + file.bytes, 0);
const largest = [...published].sort((a, b) => b.bytes - a.bytes).slice(0, 10);
for (const file of published)
  if (file.bytes >= MAX_FILE_BYTES)
    problems.push(`${file.path} is ${file.bytes} bytes; GitHub accepts files below ${MAX_FILE_BYTES}`);
if (total >= MAX_SITE_BYTES)
  problems.push(`the site is ${total} bytes; GitHub Pages publishes at most ${MAX_SITE_BYTES}`);

const folderBytes = (prefix) =>
  published
    .filter((file) => file.path.startsWith(prefix))
    .reduce((sum, file) => sum + file.bytes, 0);
const report = {
  site,
  basePath: base || 'detected by 404.html',
  files: published.length,
  bytes: total,
  megabytes: Math.round(total / 1e5) / 10,
  limits: { maxFileBytes: MAX_FILE_BYTES, maxSiteBytes: MAX_SITE_BYTES },
  parts: {
    scripts: published
      .filter((file) => !file.path.includes('/') && file.path.endsWith('.js'))
      .reduce((sum, file) => sum + file.bytes, 0),
    assets: folderBytes('assets/'),
    videos: folderBytes('web-hosted/'),
    models: modelsUrl ? folderBytes(`${modelsUrl.replace(/^\.?\/+|\/+$/g, '')}/`) : 0,
  },
  wasm: published.filter((file) => file.path.endsWith('.wasm')).length,
  largest,
  modelsUrl: modelsUrl ?? null,
  models: models ?? null,
  added: added.map((name) => ({ name, bytes: folderBytes(`${name}/`) })),
  sourceUrl: sourceUrl ?? null,
  problems,
};
writeFileSync(`${site}.report.json`, `${JSON.stringify(report, null, 2)}\n`);

console.log(
  `${site}: ${report.files} files, ${report.megabytes} MB, largest ${largest[0]?.path} (${largest[0]?.bytes} bytes)`
);
if (problems.length) {
  for (const problem of problems) console.error(`error: ${problem}`);
  process.exit(1);
}
