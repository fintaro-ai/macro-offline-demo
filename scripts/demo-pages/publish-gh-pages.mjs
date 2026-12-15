#!/usr/bin/env node
// Publishes a packed demo site (pack.mjs) into the `gh-pages` branch, either
// as the root of the site or into one lane's folder, keeping the other part.
// See docs/demo/HOSTING.md („Lanes“).
//
//   node scripts/demo-pages/publish-gh-pages.mjs --site=DIR --root \
//     --remote=URL [--message=TEXT] [--dry-run=OUT]
//   node scripts/demo-pages/publish-gh-pages.mjs --site=DIR --lane=NAME \
//     --remote=URL [--message=TEXT] [--dry-run=OUT]
//
// It clones the branch with depth 1, swaps in the new part, and pushes one
// orphan commit, so the branch never grows a history of 300 MB sites. The
// push expects the commit it cloned: when another publish got there first,
// it starts over from the new state (`--retries`, default 3).
//
//   --root          the site becomes the root; lanes listed in `lanes.json`
//                   and still configured in --lanes-config stay.
//   --lane=NAME     the site becomes `<NAME>/`; the root and other lanes stay.
//   --lanes-config  the lane configuration (default .github/demo-lanes.json).
//   --branch        the branch (default gh-pages).
//   --dry-run[=OUT] assembles into OUT (default a temporary folder) and prints
//                   a summary, without committing or pushing.
import { execFileSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

/** GitHub's limits, as in pack.mjs: one file, the whole published site. */
const MAX_FILE_BYTES = 100_000_000;
const MAX_SITE_BYTES = 1_000_000_000;
const LANE_NAME = /^[a-z0-9][a-z0-9-]{0,31}$/;
export const LANES_MANIFEST = 'lanes.json';
const LANES_MARKER = "'__DEMO_LANES__'";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, '../..');

/** A remote URL without the credentials it may carry, for logs. */
export function redact(url) {
  return url.replace(/\/\/[^/@]+@/, '//***@');
}

function git(args, options = {}) {
  return execFileSync('git', args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    ...options,
  }).trim();
}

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

/** The lanes the configuration lists (`{"<lane>": {...}}`). */
export function readLaneConfig(path) {
  if (!existsSync(path)) return {};
  const config = JSON.parse(readFileSync(path, 'utf8'));
  for (const name of Object.keys(config)) {
    if (!LANE_NAME.test(name)) throw new Error(`${path}: ${JSON.stringify(name)} is not a lane name (a-z, 0-9, -)`);
  }
  return config;
}

function readManifest(tree) {
  const path = join(tree, LANES_MANIFEST);
  if (!existsSync(path)) return [];
  const lanes = JSON.parse(readFileSync(path, 'utf8')).lanes ?? [];
  return lanes.filter((name) => LANE_NAME.test(name) && existsSync(join(tree, name)));
}

/**
 * Clones `branch` of `remote` into `into` with depth 1. Returns the commit it
 * cloned, or null when the branch does not exist yet (an empty tree).
 */
function cloneBranch(remote, branch, into) {
  rmSync(into, { recursive: true, force: true });
  mkdirSync(into, { recursive: true });
  const heads = git(['ls-remote', '--heads', remote, branch]);
  if (!heads) return null;
  git(['clone', '--quiet', '--depth', '1', '--single-branch', '--branch', branch, '--no-tags', remote, into]);
  return git(['rev-parse', 'HEAD'], { cwd: into });
}

/**
 * Turns the cloned tree into the next one: the new root or lane from `site`,
 * the kept part from the clone. Returns the lanes the tree now holds.
 */
export function assemble({ tree, site, lane, configured }) {
  const existing = readManifest(tree);
  rmSync(join(tree, '.git'), { recursive: true, force: true });

  let lanes;
  if (lane) {
    // A lane: the root and the other lanes stay; this lane's folder is new.
    const holder = join(tree, lane);
    if (existsSync(holder) && !existing.includes(lane))
      throw new Error(`the published root already has ${lane}/; pick another lane name`);
    rmSync(holder, { recursive: true, force: true });
    cpSync(site, holder, { recursive: true });
    lanes = [...new Set([...existing, lane])].sort();
  } else {
    // The root: everything but the kept lanes goes; a lane no longer
    // configured goes too (its removal from the configuration).
    lanes = existing.filter((name) => !configured || name in configured).sort();
    for (const entry of readdirSync(tree)) {
      if (!lanes.includes(entry)) rmSync(join(tree, entry), { recursive: true, force: true });
    }
    for (const entry of readdirSync(site)) {
      if (lanes.includes(entry))
        throw new Error(`the root site has ${entry}/, which is a lane's folder`);
      cpSync(join(site, entry), join(tree, entry), { recursive: true });
    }
  }

  writeFileSync(join(tree, LANES_MANIFEST), `${JSON.stringify({ lanes }, null, 2)}\n`);
  writeFileSync(join(tree, '.nojekyll'), '');
  // Pages answers every missing path with the root's 404.html, a lane's too.
  const notFound = join(tree, '404.html');
  if (existsSync(notFound)) {
    const page = readFileSync(notFound, 'utf8');
    const listed = page.replace(/var lanes = (?:'__DEMO_LANES__'|\[[^\]]*\]);/, `var lanes = ${JSON.stringify(lanes)};`);
    writeFileSync(notFound, listed);
  }
  return lanes;
}

/** Sizes of the tree, per top-level part, and the limits it breaks. */
export function measure(tree, limits = {}) {
  const maxSite = limits.maxSiteBytes ?? MAX_SITE_BYTES;
  const maxFile = limits.maxFileBytes ?? MAX_FILE_BYTES;
  const parts = {};
  const problems = [];
  let total = 0;
  let files = 0;
  for (const file of filesOf(tree)) {
    const path = relative(tree, file).split(sep).join('/');
    if (path.startsWith('.git/')) continue;
    const bytes = statSync(file).size;
    total += bytes;
    files += 1;
    const top = path.includes('/') ? path.slice(0, path.indexOf('/')) : '(root files)';
    parts[top] = (parts[top] ?? 0) + bytes;
    if (bytes >= maxFile) problems.push(`${path} is ${bytes} bytes; GitHub accepts files below ${maxFile}`);
  }
  if (total >= maxSite)
    problems.push(`the site would be ${total} bytes (${Math.round(total / 1e6)} MB); GitHub Pages publishes at most ${maxSite}. Leave the videos out of a lane ("videos": false) or remove a lane.`);
  return { total, files, parts, problems };
}

function summary(tree, lanes, size) {
  const lines = [`${tree}: ${size.files} files, ${Math.round(size.total / 1e5) / 10} MB, lanes: ${lanes.join(', ') || 'none'}`];
  const laneBytes = (name) =>
    Object.entries(size.parts)
      .filter(([top]) => top === name)
      .reduce((sum, [, bytes]) => sum + bytes, 0);
  const rootBytes = size.total - lanes.reduce((sum, name) => sum + laneBytes(name), 0);
  lines.push(`  root: ${Math.round(rootBytes / 1e5) / 10} MB`);
  for (const name of lanes) lines.push(`  ${name}/: ${Math.round(laneBytes(name) / 1e5) / 10} MB`);
  return lines.join('\n');
}

function commitAndPush({ tree, remote, branch, message, expected }) {
  const identity = [
    '-c', `user.name=${process.env.GIT_AUTHOR_NAME || 'demo-pages'}`,
    '-c', `user.email=${process.env.GIT_AUTHOR_EMAIL || 'demo-pages@users.noreply.github.com'}`,
  ];
  git(['init', '--quiet', '-b', branch], { cwd: tree });
  git(['add', '-A'], { cwd: tree });
  git([...identity, 'commit', '--quiet', '--no-verify', '-m', message], { cwd: tree });
  const lease = `--force-with-lease=refs/heads/${branch}:${expected ?? ''}`;
  try {
    git(['push', '--quiet', lease, remote, `HEAD:refs/heads/${branch}`], { cwd: tree });
    return true;
  } catch (error) {
    const text = `${error.stderr ?? ''}${error.message ?? ''}`;
    if (/stale info|rejected|fetch first|non-fast-forward/i.test(text)) return false;
    throw new Error(`push to ${redact(remote)} failed: ${redact(text)}`);
  }
}

export function publish(options) {
  const { site, remote, lane, root, dryRun } = options;
  const branch = options.branch ?? 'gh-pages';
  const retries = options.retries ?? 3;
  if (!site || !existsSync(join(site, 'index.html'))) throw new Error('--site must be a packed site (it has no index.html)');
  if (!existsSync(join(site, '.nojekyll'))) throw new Error('--site has no .nojekyll: pack it with scripts/demo-pages/pack.mjs');
  if (Boolean(lane) === Boolean(root)) throw new Error('pass exactly one of --root and --lane=NAME');
  if (lane && !LANE_NAME.test(lane)) throw new Error(`--lane=${lane} is not a lane name (a-z, 0-9, -)`);
  if (!remote) throw new Error('--remote is required');
  const configured = options.lanesConfig === false ? undefined : readLaneConfig(options.lanesConfig ?? join(repoRoot, '.github/demo-lanes.json'));
  if (dryRun && existsSync(dryRun) && readdirSync(dryRun).length > 0)
    throw new Error(`--dry-run=${dryRun} must be a new or empty folder: it is emptied first`);
  const message = options.message ?? (lane ? `Publish demo lane ${lane}` : 'Publish demo root');

  for (let attempt = 1; attempt <= retries; attempt++) {
    const tree = dryRun ? resolve(dryRun) : mkdtempSync(join(tmpdir(), 'demo-pages-'));
    try {
      const expected = cloneBranch(remote, branch, tree);
      const lanes = assemble({ tree, site: resolve(site), lane, configured });
      const size = measure(tree, options);
      const report = summary(tree, lanes, size);
      if (size.problems.length) throw new Error(`${report}\n${size.problems.map((problem) => `error: ${problem}`).join('\n')}`);
      if (dryRun) return { pushed: false, lanes, size, report };
      if (commitAndPush({ tree, remote, branch, message, expected })) return { pushed: true, lanes, size, report };
      console.error(`${redact(remote)} ${branch} moved while publishing; starting over (${attempt}/${retries})`);
    } finally {
      if (!dryRun) rmSync(tree, { recursive: true, force: true });
    }
  }
  throw new Error(`${branch} kept moving; gave up after ${retries} attempts`);
}

function parseArgs(argv) {
  const value = (name) => {
    const found = argv.find((arg) => arg === `--${name}` || arg.startsWith(`--${name}=`));
    if (found === undefined) return undefined;
    return found.includes('=') ? found.slice(found.indexOf('=') + 1) : true;
  };
  const dryRun = value('dry-run');
  const number = (name) => (value(name) === undefined ? undefined : Number(value(name)));
  return {
    site: value('site'),
    remote: value('remote'),
    lane: value('lane'),
    root: value('root') === true,
    branch: value('branch'),
    message: value('message'),
    lanesConfig: value('lanes-config'),
    retries: number('retries'),
    maxSiteBytes: number('max-site-bytes'),
    dryRun: dryRun === true ? mkdtempSync(join(tmpdir(), 'demo-pages-dry-')) : dryRun,
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const result = publish(parseArgs(process.argv.slice(2)));
    console.log(result.report);
    console.log(result.pushed ? 'published' : 'dry run: nothing pushed');
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
