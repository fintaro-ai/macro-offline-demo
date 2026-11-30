import type { DemoStore } from '../../store/store';
import { TPD } from './model';

/** A pull request as stored: GitHub's fields plus the demo's links. */
export type PullRequestRow = {
  /** The foreign entity record id (the PR route id). */
  id: string;
  githubKey: string;
  owner: string;
  repo: string;
  repositoryId: string;
  number: number;
  title: string;
  description: string;
  status: 'open' | 'closed' | 'merged';
  draft: boolean;
  authorKey: string;
  assigneeKeys: string[];
  reviewerKeys: string[];
  reviews: { key: string; state: string; submittedAt: string; body?: string }[];
  labels: { name: string; color: string }[];
  checks: { name: string; status: string; conclusion: string | null }[];
  comments: {
    id: number;
    authorKey: string;
    body: string;
    createdAt: string;
    path?: string;
    line?: number;
    bot?: boolean;
  }[];
  additions: number;
  deletions: number;
  headBranch: string;
  baseBranch: string;
  files: { path: string; additions: number; deletions: number; patch: string; status?: string }[];
  createdAt: string;
  updatedAt: string;
  mergedAt: string | null;
  closedAt: string | null;
  mergedByKey: string | null;
  taskIds: string[];
};

export function pullRequestsTable(store: DemoStore) {
  return store.table<PullRequestRow>(TPD.prs);
}

/** Set by the reviews module: a stored PR as the `github_prs` list returns it. */
let toGithubPullRequest: (store: DemoStore, row: PullRequestRow) => unknown = (
  _store,
  row
) => row;

export function setGithubPullRequestMapper(mapper: typeof toGithubPullRequest) {
  toGithubPullRequest = mapper;
}

export function prsForTask(store: DemoStore, taskId: string) {
  return pullRequestsTable(store)
    .list((pr) => pr.taskIds.includes(taskId))
    .map((pr) => toGithubPullRequest(store, pr));
}
