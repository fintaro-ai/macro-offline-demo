// node --test scripts/demo-pages/lane-merge.test.mjs
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import { fingerprint, lanePulls, lanesFor, merge, plan, planRun, readConfig } from './lane-merge.mjs';

const REPO = 'owner/demo';
let work;

const git = (args, cwd) =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.test', ...args], {
    cwd,
    encoding: 'utf8',
  }).trim();

/** A pull request as the GitHub API lists it. */
const pull = (number, ref, sha, repo = REPO) => ({
  number,
  state: 'open',
  base: { ref: 'main' },
  head: { ref, sha, repo: repo ? { full_name: repo } : null },
});

/**
 * A remote with main and pull request heads under refs/pull/N/head, a clone
 * of it to merge in, and the lane configuration.
 */
function setup() {
  const remote = join(work, 'remote.git');
  const seed = join(work, 'seed');
  git(['init', '--quiet', '--bare', '-b', 'main', remote]);
  git(['init', '--quiet', '-b', 'main', seed]);
  writeFileSync(join(seed, 'a.txt'), 'base\n');
  writeFileSync(join(seed, 'b.txt'), 'base\n');
  git(['add', '-A'], seed);
  git(['commit', '--quiet', '-m', 'base'], seed);
  git(['push', '--quiet', remote, 'main'], seed);

  const heads = {};
  const branch = (number, name, file, text) => {
    git(['checkout', '--quiet', '-b', name, 'main'], seed);
    writeFileSync(join(seed, file), text);
    git(['commit', '--quiet', '-am', name], seed);
    git(['push', '--quiet', remote, `HEAD:refs/heads/${name}`, `HEAD:refs/pull/${number}/head`], seed);
    heads[number] = git(['rev-parse', 'HEAD'], seed);
    git(['checkout', '--quiet', 'main'], seed);
  };
  branch(12, 'team-a/first', 'a.txt', 'first\n');
  branch(13, 'team-a/second', 'b.txt', 'second\n');
  branch(14, 'team-a/clash', 'a.txt', 'clash\n');
  branch(15, 'other/work', 'b.txt', 'other\n');

  const clone = join(work, 'clone');
  git(['clone', '--quiet', remote, clone]);
  const config = join(work, 'demo-lanes.json');
  writeFileSync(config, JSON.stringify({ 'team-a': { branchPrefix: 'team-a/', videos: false } }));
  const pulls = join(work, 'pulls.json');
  writeFileSync(
    pulls,
    JSON.stringify([
      pull(14, 'team-a/clash', heads[14]),
      pull(13, 'team-a/second', heads[13]),
      pull(12, 'team-a/first', heads[12]),
      pull(15, 'other/work', heads[15]),
      pull(16, 'team-a/from-fork', heads[12], 'someone/fork'),
    ])
  );
  return { remote, seed, clone, config, pulls, heads, options: { lane: 'team-a', repo: REPO, config, pulls, cwd: clone } };
}

beforeEach(() => {
  work = mkdtempSync(join(tmpdir(), 'lane-merge-test-'));
});
afterEach(() => rmSync(work, { recursive: true, force: true }));

test('merges the lane’s pull requests in order and skips one that conflicts', () => {
  const { clone, heads, options } = setup();
  const out = join(work, 'lane.json');

  const result = merge({ ...options, out });

  assert.deepEqual(
    result.merged.map((each) => each.number),
    [12, 13]
  );
  assert.deepEqual(result.skipped, [{ number: 14, branch: 'team-a/clash', sha: heads[14], reason: 'conflict' }]);
  assert.equal(readFileSync(join(clone, 'a.txt'), 'utf8'), 'first\n');
  assert.equal(readFileSync(join(clone, 'b.txt'), 'utf8'), 'second\n');
  assert.equal(git(['status', '--porcelain'], clone), '');
  const written = JSON.parse(readFileSync(out, 'utf8'));
  assert.equal(written.lane, 'team-a');
  assert.equal(written.main.sha, result.main.sha);
  assert.equal(written.videos, false);
  assert.equal(written.fingerprint, result.fingerprint);
});

test('the plan reports a change only when main or a head moved', () => {
  const { options } = setup();
  const published = join(work, 'published.json');

  const first = plan({ ...options, published });
  assert.equal(first.changed, true);

  writeFileSync(published, JSON.stringify({ fingerprint: first.fingerprint }));
  assert.equal(plan({ ...options, published }).changed, false);

  const moved = JSON.parse(readFileSync(options.pulls, 'utf8'));
  moved[0].head.sha = '0'.repeat(40);
  writeFileSync(options.pulls, JSON.stringify(moved));
  assert.equal(plan({ ...options, published }).changed, true);
});

test('the run plan needs no history and lists only the lanes to build', () => {
  const { remote, seed, config, pulls } = setup();
  // An empty repository stands in for the plan job's sparse checkout.
  const empty = join(work, 'empty');
  git(['init', '--quiet', empty]);
  const publishedDir = join(work, 'published');
  const run = { repo: REPO, config, pulls, cwd: empty, remote, publishedDir, event: 'schedule' };

  const first = planRun(run);
  assert.deepEqual(first.lanes, ['team-a']);
  assert.equal(first.plans[0].main, git(['rev-parse', 'main'], seed));
  assert.equal(git(['rev-list', '--all'], empty), '');

  mkdirSync(join(publishedDir, 'team-a'), { recursive: true });
  writeFileSync(join(publishedDir, 'team-a', 'lane.json'), JSON.stringify({ fingerprint: first.plans[0].fingerprint }));
  const unchanged = planRun(run);
  assert.deepEqual(unchanged.lanes, []);
  assert.equal(unchanged.plans[0].changed, false);
  assert.deepEqual(planRun({ ...run, force: 'true' }).lanes, ['team-a']);

  // A push to main moves the fingerprint.
  writeFileSync(join(seed, 'a.txt'), 'later\n');
  git(['commit', '--quiet', '-am', 'later'], seed);
  git(['push', '--quiet', remote, 'main'], seed);
  assert.deepEqual(planRun(run).lanes, ['team-a']);
  assert.deepEqual(planRun({ ...run, event: 'push', ref: 'other/work' }).plans, []);
});

test('only this repository’s branches with the prefix enter a lane', () => {
  const pulls = [
    pull(3, 'team-a/x', 'c'),
    pull(1, 'team-a/y', 'a'),
    pull(2, 'team-ab/z', 'b'),
    pull(4, 'team-a/fork', 'd', 'someone/fork'),
    pull(5, 'team-a/gone', 'e', null),
    { ...pull(6, 'team-a/elsewhere', 'f'), base: { ref: 'release' } },
  ];

  assert.deepEqual(lanePulls(pulls, { prefix: 'team-a/', repo: REPO }), [
    { number: 1, branch: 'team-a/y', sha: 'a' },
    { number: 3, branch: 'team-a/x', sha: 'c' },
  ]);
});

test('a run builds the lanes its event feeds', () => {
  const config = { 'team-a': { branchPrefix: 'team-a/' }, 'team-b': { branchPrefix: 'team-b/' } };

  assert.deepEqual(lanesFor(config, { event: 'schedule' }), ['team-a', 'team-b']);
  assert.deepEqual(lanesFor(config, { event: 'push', ref: 'main' }), ['team-a', 'team-b']);
  assert.deepEqual(lanesFor(config, { event: 'push', ref: 'team-b/fix' }), ['team-b']);
  assert.deepEqual(lanesFor(config, { event: 'push', ref: 'unrelated' }), []);
  assert.deepEqual(lanesFor(config, { event: 'workflow_dispatch', lane: 'team-a' }), ['team-a']);
  assert.throws(() => lanesFor(config, { lane: 'nope' }), /no lane nope/);
});

test('the fingerprint follows main, the heads and the lane’s settings', () => {
  const base = { lane: 'team-a', settings: { branchPrefix: 'team-a/' }, main: 'm1', pulls: [{ number: 1, sha: 'a' }] };

  assert.equal(fingerprint(base), fingerprint({ ...base }));
  assert.notEqual(fingerprint(base), fingerprint({ ...base, main: 'm2' }));
  assert.notEqual(fingerprint(base), fingerprint({ ...base, pulls: [{ number: 1, sha: 'b' }] }));
  assert.notEqual(fingerprint(base), fingerprint({ ...base, settings: { branchPrefix: 'team-a/', videos: false } }));
});

test('the configuration refuses a lane name a folder cannot carry', () => {
  const path = join(work, 'bad.json');
  writeFileSync(path, JSON.stringify({ 'Team A': { branchPrefix: 'x/' } }));
  assert.throws(() => readConfig(path), /not a lane name/);
  writeFileSync(path, JSON.stringify({ 'team-a': { branchPrefix: 'x' } }));
  assert.throws(() => readConfig(path), /branchPrefix/);
});
