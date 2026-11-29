// Writes the facts „Über diese Demo“ shows: the upstream commit the demo is
// based on and the inventory of open upstream pull requests merged into it.
//
//   bun apps/web/src/demo/ui/scripts/build-about.ts --inventory=<dir>
//
// `<dir>` holds the integration run's `pr_apply_pass2.tsv` (one row per pull
// request: number, how it applied, files, title) and, once conflicts were
// worked through, `pr_resolved_summary.json` (the final status of each). The
// summary wins where both exist. Without either file the pull requests are
// written as `null`, which the dialog shows as pending. The upstream commit
// comes from the commit that based the demo branch on upstream main.
//
// Output: apps/web/src/demo/assets/demo-shell/about.json (commit it).

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

type PullRequestStatus = 'scripted' | 'resolved' | 'skipped';

type PullRequest = { number: number; title: string; status: PullRequestStatus };

export type DemoAboutFacts = {
  upstream: { repo: string; commit: string; date: string } | null;
  pullRequests: {
    total: number;
    integrated: number;
    scripted: number;
    resolved: number;
    skipped: number;
    items: PullRequest[];
  } | null;
};

const HERE = dirname(fileURLToPath(import.meta.url));
const OUTPUT = resolve(HERE, '../../assets/demo-shell/about.json');
const UPSTREAM_REPO = 'macro-inc/macro';

function argument(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv
    .find((arg) => arg.startsWith(prefix))
    ?.slice(prefix.length);
}

/** `fix(x): something (#123)` → `fix(x): something`. */
function cleanTitle(title: string): string {
  return title.replace(/\s*\(#\d+\)\s*$/, '').trim();
}

function readUpstream(): DemoAboutFacts['upstream'] {
  const log = spawnSync(
    'git',
    [
      'log',
      '-n',
      '1',
      '--format=%B',
      '--grep=base the demo on upstream',
    ],
    { cwd: HERE, encoding: 'utf8' }
  );
  const match = /upstream main at ([0-9a-f]{7,40}) \((\d{4}-\d{2}-\d{2})\)/.exec(
    log.stdout ?? ''
  );
  if (!match?.[1] || !match[2]) return null;
  return { repo: UPSTREAM_REPO, commit: match[1], date: match[2] };
}

/** Rows of the apply pass: what applied cleanly before conflicts were resolved. */
function readApplyPass(file: string): Map<number, PullRequest> {
  const rows = new Map<number, PullRequest>();
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const [number, outcome, , title] = line.split('\t');
    const pr = Number(number);
    if (!Number.isInteger(pr) || !outcome) continue;
    // Clean applies were integrated by the script; conflicts await the summary.
    const status: PullRequestStatus =
      outcome === 'conflict' ? 'skipped' : 'scripted';
    rows.set(pr, { number: pr, title: cleanTitle(title ?? ''), status });
  }
  return rows;
}

type SummaryRow = { pr?: unknown; subject?: unknown; status?: unknown };

function summaryStatus(status: unknown): PullRequestStatus | undefined {
  if (status === 'integrated-scripted') return 'scripted';
  if (status === 'integrated-resolved') return 'resolved';
  if (status === 'skipped' || status === 'reverted') return 'skipped';
  return undefined;
}

function readSummary(file: string, rows: Map<number, PullRequest>): void {
  const parsed: unknown = JSON.parse(readFileSync(file, 'utf8'));
  const prs =
    typeof parsed === 'object' && parsed !== null && 'prs' in parsed
      ? (parsed as { prs: unknown }).prs
      : undefined;
  if (!Array.isArray(prs)) return;
  for (const row of prs as SummaryRow[]) {
    const pr = Number(row.pr);
    const status = summaryStatus(row.status);
    if (!Number.isInteger(pr) || !status) continue;
    const title =
      typeof row.subject === 'string'
        ? cleanTitle(row.subject)
        : (rows.get(pr)?.title ?? '');
    rows.set(pr, { number: pr, title, status });
  }
}

function readPullRequests(dir: string | undefined): DemoAboutFacts['pullRequests'] {
  if (!dir) return null;
  const applyPass = join(dir, 'pr_apply_pass2.tsv');
  const summary = join(dir, 'pr_resolved_summary.json');
  if (!existsSync(applyPass) && !existsSync(summary)) return null;

  const rows = existsSync(applyPass)
    ? readApplyPass(applyPass)
    : new Map<number, PullRequest>();
  if (existsSync(summary)) readSummary(summary, rows);

  const items = [...rows.values()].sort((a, b) => a.number - b.number);
  const count = (status: PullRequestStatus) =>
    items.filter((item) => item.status === status).length;
  const scripted = count('scripted');
  const resolved = count('resolved');
  return {
    total: items.length,
    integrated: scripted + resolved,
    scripted,
    resolved,
    skipped: count('skipped'),
    items,
  };
}

const facts: DemoAboutFacts = {
  upstream: readUpstream(),
  pullRequests: readPullRequests(argument('inventory')),
};

mkdirSync(dirname(OUTPUT), { recursive: true });
writeFileSync(OUTPUT, `${JSON.stringify(facts, null, 2)}\n`);
console.log(
  `wrote ${OUTPUT}: upstream ${facts.upstream?.commit ?? 'unknown'}, ` +
    (facts.pullRequests
      ? `${facts.pullRequests.integrated} of ${facts.pullRequests.total} pull requests integrated`
      : 'pull requests pending')
);
