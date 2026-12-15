#!/usr/bin/env node
// A demo lane's source: main plus every open pull request from this
// repository whose branch starts with the lane's prefix, merged in PR order.
// See docs/demo/HOSTING.md („Lanes“) and .github/workflows/demo-lane.yml.
//
//   node scripts/demo-pages/lane-merge.mjs plan [--event=push --ref=BRANCH | --lane=NAME] [--force]
//     Picks the lanes a run feeds (all of them by default; those whose prefix
//     matches BRANCH for a push to a branch other than main), computes each
//     one's fingerprint and prints, as `lanes`, those whose fingerprint differs
//     from the lane.json published on gh-pages (all of them with --force).
//     Needs no checkout history: main's head comes from `git ls-remote`, the
//     published lane.json from the GitHub API (--published-dir=DIR reads
//     DIR/<lane>/lane.json instead; --pages-branch, default gh-pages).
//   node scripts/demo-pages/lane-merge.mjs merge --lane=NAME --out=FILE
//     Checks out main (detached), merges each pull request with --no-ff, skips
//     one that conflicts, and writes the lane.json the site carries to FILE.
//
// Common options: --config (default .github/demo-lanes.json), --repo=OWNER/NAME
// (default $GITHUB_REPOSITORY), --remote (default origin), --base (default
// main), --pulls=FILE (a pull request list instead of asking the GitHub API).
// With $GITHUB_OUTPUT set, `plan` and `merge` also write their results there.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const LANE_NAME = /^[a-z0-9][a-z0-9-]{0,31}$/;
const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, '../..');

function git(args, options = {}) {
  return execFileSync('git', args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    ...options,
  }).trim();
}

/** `{"<lane>": {"branchPrefix": "<prefix>/", "videos": false}}`, checked. */
export function readConfig(path) {
  const config = JSON.parse(readFileSync(path, 'utf8'));
  for (const [name, lane] of Object.entries(config)) {
    if (!LANE_NAME.test(name)) throw new Error(`${path}: ${JSON.stringify(name)} is not a lane name (a-z, 0-9, -)`);
    if (typeof lane.branchPrefix !== 'string' || !lane.branchPrefix.endsWith('/') || lane.branchPrefix.length < 2)
      throw new Error(`${path}: lane ${name} needs a branchPrefix ending in "/"`);
  }
  return config;
}

/** The lanes one run builds: a push to a branch builds the lanes it feeds. */
export function lanesFor(config, { event, ref, lane, base = 'main' }) {
  if (lane) {
    if (!(lane in config)) throw new Error(`no lane ${lane} in the lane configuration`);
    return [lane];
  }
  if (event === 'push' && ref && ref !== base) {
    return Object.keys(config).filter((name) => ref.startsWith(config[name].branchPrefix));
  }
  return Object.keys(config);
}

/**
 * Open pull requests into `base` as the GitHub API lists them, reduced to
 * what a lane needs. A fork's pull request never enters a lane: its code
 * would run in a job that can write to the site.
 */
export function lanePulls(pulls, { prefix, repo, base = 'main' }) {
  return pulls
    .filter((pull) => pull.state === undefined || pull.state === 'open')
    .filter((pull) => pull.base?.ref === undefined || pull.base.ref === base)
    .filter((pull) => pull.head?.ref?.startsWith(prefix))
    .filter((pull) => pull.head?.repo?.full_name === repo)
    .map((pull) => ({ number: pull.number, branch: pull.head.ref, sha: pull.head.sha }))
    .sort((a, b) => a.number - b.number);
}

/** What a lane's build depends on: main, each pull request's head, the lane's settings. */
export function fingerprint({ lane, settings, main, pulls }) {
  const input = JSON.stringify({
    lane,
    settings,
    main,
    pulls: pulls.map((pull) => [pull.number, pull.sha]),
  });
  return createHash('sha256').update(input).digest('hex').slice(0, 32);
}

function listPulls({ repo, base, pullsFile }) {
  if (pullsFile) return JSON.parse(readFileSync(pullsFile, 'utf8'));
  const out = execFileSync(
    'gh',
    ['api', '--paginate', `repos/${repo}/pulls?state=open&base=${encodeURIComponent(base)}&per_page=100`, '--jq', '.[]'],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }
  );
  return out
    .split('\n')
    .filter((line) => line.trim())
    .map((line) => JSON.parse(line));
}

/** main's head on the remote, without fetching any objects. */
function remoteHead({ remote, base, cwd }) {
  const sha = git(['ls-remote', '--heads', remote, `refs/heads/${base}`], { cwd }).split(/\s+/)[0];
  if (!sha) throw new Error(`${remote} has no branch ${base}`);
  return sha;
}

function fetchMain({ remote, base, cwd }) {
  git(['fetch', '--quiet', '--no-tags', remote, `+refs/heads/${base}:refs/lane/base`], { cwd });
  return git(['rev-parse', 'refs/lane/base'], { cwd });
}

function setOutputs(values) {
  if (!process.env.GITHUB_OUTPUT) return;
  appendFileSync(
    process.env.GITHUB_OUTPUT,
    Object.entries(values)
      .map(([key, value]) => `${key}=${value}\n`)
      .join('')
  );
}

function configOf(options) {
  return readConfig(options.config ?? resolve(repoRoot, '.github/demo-lanes.json'));
}

function context(options) {
  const config = configOf(options);
  const lane = options.lane;
  if (!lane || !(lane in config)) throw new Error(`--lane must name a lane of the configuration (${Object.keys(config).join(', ')})`);
  const repo = options.repo ?? process.env.GITHUB_REPOSITORY;
  if (!repo) throw new Error('--repo=OWNER/NAME (or $GITHUB_REPOSITORY) is required');
  const base = options.base ?? 'main';
  const remote = options.remote ?? 'origin';
  const settings = config[lane];
  const pulls = lanePulls(listPulls({ repo, base, pullsFile: options.pulls }), {
    prefix: settings.branchPrefix,
    repo,
    base,
  });
  return { lane, settings, repo, base, remote, pulls, cwd: options.cwd ?? process.cwd() };
}

/** The fingerprint in a lane.json file; none when it is missing or unreadable. */
function fingerprintIn(path) {
  if (!path || !existsSync(path)) return undefined;
  try {
    return JSON.parse(readFileSync(path, 'utf8')).fingerprint;
  } catch {
    return undefined;
  }
}

/** The fingerprint of the lane.json on the pages branch, read through the GitHub API. */
function publishedFingerprint({ repo, lane, pagesBranch }) {
  try {
    const raw = execFileSync(
      'gh',
      ['api', '-H', 'Accept: application/vnd.github.raw', `repos/${repo}/contents/${lane}/lane.json?ref=${encodeURIComponent(pagesBranch)}`],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }
    );
    return JSON.parse(raw).fingerprint;
  } catch {
    return undefined;
  }
}

/**
 * The lane's fingerprint and whether the published lane.json (the file at
 * `published`, or the fingerprint `publishedFingerprint`) has another.
 */
export function plan(options) {
  const { lane, settings, remote, base, pulls, cwd } = context(options);
  const main = remoteHead({ remote, base, cwd });
  const print = fingerprint({ lane, settings, main, pulls });
  const published = 'publishedFingerprint' in options ? options.publishedFingerprint : fingerprintIn(options.published);
  return { lane, main, pulls, fingerprint: print, changed: print !== published };
}

/**
 * The plan of one run: each lane its event feeds, and as `lanes` those to
 * build (changed, or all of them with `force`). Runs before any build job, so
 * an unchanged lane costs no build runner and no clone.
 */
export function planRun(options) {
  const config = configOf(options);
  const plans = lanesFor(config, options).map((lane) => {
    const published = options.publishedDir
      ? fingerprintIn(join(options.publishedDir, lane, 'lane.json'))
      : publishedFingerprint({
          repo: options.repo ?? process.env.GITHUB_REPOSITORY,
          lane,
          pagesBranch: options.pagesBranch ?? 'gh-pages',
        });
    return plan({ ...options, lane, publishedFingerprint: published });
  });
  const force = options.force === true || options.force === 'true';
  return { plans, lanes: plans.filter((each) => force || each.changed).map((each) => each.lane) };
}

/** Merges the lane onto main in the working tree and describes the result. */
export function merge(options) {
  const { lane, settings, remote, base, pulls, cwd } = context(options);
  const main = fetchMain({ remote, base, cwd });
  const identity = [
    '-c', `user.name=${process.env.GIT_AUTHOR_NAME || 'demo-lane'}`,
    '-c', `user.email=${process.env.GIT_AUTHOR_EMAIL || 'demo-lane@users.noreply.github.com'}`,
  ];
  git(['checkout', '--quiet', '--detach', main], { cwd });

  const merged = [];
  const skipped = [];
  for (const pull of pulls) {
    // The pull request's head as GitHub has it, whatever the branch holds now.
    try {
      git(['fetch', '--quiet', '--no-tags', remote, `+refs/pull/${pull.number}/head:refs/lane/pull/${pull.number}`], { cwd });
    } catch {
      skipped.push({ ...pull, reason: 'not fetched' });
      continue;
    }
    const head = git(['rev-parse', `refs/lane/pull/${pull.number}`], { cwd });
    if (head !== pull.sha) {
      skipped.push({ ...pull, reason: 'moved while merging' });
      continue;
    }
    try {
      git([...identity, 'merge', '--quiet', '--no-ff', '--no-edit', '-m', `Lane ${lane}: merge #${pull.number}`, head], { cwd });
      merged.push(pull);
    } catch {
      git(['merge', '--abort'], { cwd });
      skipped.push({ ...pull, reason: 'conflict' });
    }
  }

  const description = {
    lane,
    main: { sha: main },
    merged,
    skipped,
    fingerprint: fingerprint({ lane, settings, main, pulls }),
    videos: settings.videos !== false,
    builtAt: new Date().toISOString(),
  };
  if (options.out) writeFileSync(options.out, `${JSON.stringify(description, null, 2)}\n`);
  return description;
}

function parseArgs(argv) {
  const options = {};
  for (const arg of argv) {
    const match = /^--([a-z-]+)(?:=(.*))?$/.exec(arg);
    if (!match) continue;
    const key = match[1].replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
    options[key] = match[2] ?? true;
  }
  return options;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [command, ...rest] = process.argv.slice(2);
  const options = parseArgs(rest);
  try {
    if (command === 'plan') {
      const result = planRun(options);
      setOutputs({ lanes: JSON.stringify(result.lanes), any: String(result.lanes.length > 0) });
      for (const each of result.plans) {
        console.log(JSON.stringify({ ...each, pulls: each.pulls.map((pull) => pull.number) }));
      }
      console.log(`build: ${JSON.stringify(result.lanes)}`);
    } else if (command === 'merge') {
      const result = merge(options);
      setOutputs({ videos: String(result.videos) });
      const list = (pulls) => pulls.map((pull) => `#${pull.number}`).join(', ') || 'none';
      console.log(`lane ${result.lane}: main ${result.main.sha.slice(0, 7)}, merged ${list(result.merged)}, skipped ${list(result.skipped)}`);
      for (const pull of result.skipped) console.log(`  skipped #${pull.number}: ${pull.reason}`);
    } else {
      throw new Error('Usage: lane-merge.mjs plan|merge [options] (see the header of this file)');
    }
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
