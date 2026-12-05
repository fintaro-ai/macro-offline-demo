/**
 * Reviews: GitHub pull requests as Soup foreign entities (the Reviews list,
 * board and filters), the PR page (detail, comments, checks, changes), the
 * actions (merge, draft, close/reopen) and task links. All repositories,
 * people and bots are fictional.
 */
import {
  registerSoupEntity,
  type SoupEntity,
} from '../../graphql/soup/entities';
import { bytes, status, text } from '../../runtime/reply';
import { defineExternalRoutes, defineRoutes } from '../../runtime/router';
import { initialsAvatar } from '../../seed/avatars';
import { DEMO_PEOPLE } from '../../seed/world';
import type { DemoStore } from '../../store/store';
import { recordActivity } from './activity';
import { asArray, isRecord, OWNER, viewerId } from './model';
import { GITHUB_PEOPLE, REPOSITORIES, VIEWER_GITHUB_ID } from './reviews-ids';
import {
  type PullRequestRow,
  pullRequestsTable,
  setGithubPullRequestMapper,
} from './reviews-model';

export { GITHUB_PEOPLE, REPOSITORIES, VIEWER_GITHUB_ID };

function person(key: string) {
  const entry = GITHUB_PEOPLE[key] ?? GITHUB_PEOPLE.ci!;
  return { githubUserId: entry.id, login: entry.login };
}

function reviewDecision(pr: PullRequestRow) {
  if (pr.reviews.some((review) => review.state === 'changes_requested'))
    return 'changes_requested';
  if (pr.reviews.some((review) => review.state === 'approved'))
    return 'approved';
  return pr.reviewerKeys.length ? 'review_required' : null;
}

function checkRuns(pr: PullRequestRow) {
  return pr.checks.map((check, index) => ({
    id: Number(`${pr.number}${index + 1}`),
    name: check.name,
    status: check.status,
    conclusion: check.conclusion,
    startedAt: pr.updatedAt,
    completedAt: check.status === 'completed' ? pr.updatedAt : null,
    url: `${url(pr)}/checks`,
  }));
}

function comments(pr: PullRequestRow) {
  return pr.comments.map((comment) => {
    const author = person(comment.authorKey);
    return {
      id: comment.id,
      authorId: Number(author.githubUserId),
      authorLogin: author.login,
      authorAssociation: comment.bot ? 'NONE' : 'MEMBER',
      body: comment.body,
      createdAt: comment.createdAt,
      updatedAt: comment.createdAt,
      source: comment.path ? 'review_comment' : 'issue_comment',
      path: comment.path ?? undefined,
      line: comment.line ?? undefined,
      originalLine: comment.line ?? undefined,
      url: `https://github.example/${pr.owner}/${pr.repo}/pull/${pr.number}#comment-${comment.id}`,
    };
  });
}

function reviews(pr: PullRequestRow) {
  return pr.reviews.map((review) => {
    const reviewer = person(review.key);
    return {
      reviewerGithubUserId: reviewer.githubUserId,
      reviewerLogin: reviewer.login,
      state: review.state,
      submittedAt: review.submittedAt,
    };
  });
}

function url(pr: PullRequestRow) {
  return `https://github.example/${pr.owner}/${pr.repo}/pull/${pr.number}`;
}

/** `sourceMetadata` of the foreign entity (the enrichment contract). */
export function enrichedMetadata(pr: PullRequestRow) {
  const author = person(pr.authorKey);
  const participants = new Set([
    author.githubUserId,
    ...pr.assigneeKeys.map((key) => person(key).githubUserId),
    ...pr.reviewerKeys.map((key) => person(key).githubUserId),
    ...pr.reviews.map((review) => person(review.key).githubUserId),
    ...pr.comments.map((comment) => person(comment.authorKey).githubUserId),
  ]);
  return {
    githubKey: pr.githubKey,
    number: pr.number,
    owner: pr.owner,
    repo: pr.repo,
    repositoryId: pr.repositoryId,
    url: url(pr),
    name: pr.title,
    displayName: `${pr.repo}#${pr.number}`,
    status: pr.status,
    draft: pr.draft,
    additions: pr.additions,
    deletions: pr.deletions,
    authorId: Number(author.githubUserId),
    authorLogin: author.login,
    description: pr.description,
    head: { name: pr.headBranch, sha: null },
    base: { name: pr.baseBranch, sha: null },
    defaultBranch: 'main',
    labels: pr.labels,
    checks: checkRuns(pr),
    comments: comments(pr),
    assignees: pr.assigneeKeys.map(person),
    requestedReviewers: pr.reviewerKeys.map(person),
    requestedReviewerGithubUserIds: pr.reviewerKeys.map(
      (key) => person(key).githubUserId
    ),
    reviews: reviews(pr),
    reviewDecision: reviewDecision(pr),
    participantGithubUserIds: [...participants],
    githubCreatedAt: pr.createdAt,
    mergedAt: pr.mergedAt,
    closedAt: pr.closedAt,
    mergedBy: pr.mergedByKey ? person(pr.mergedByKey) : null,
    closedBy: pr.status === 'closed' ? person(pr.authorKey) : null,
  };
}

/** `GET /github_pull_requests/{id}`. */
function storedPullRequest(pr: PullRequestRow) {
  const author = person(pr.authorKey);
  return {
    id: pr.id,
    githubKey: pr.githubKey,
    number: pr.number,
    owner: pr.owner,
    repo: pr.repo,
    url: url(pr),
    title: pr.title,
    description: pr.description,
    status: pr.status,
    draft: pr.draft,
    additions: pr.additions,
    deletions: pr.deletions,
    authorGithubUserId: author.githubUserId,
    authorLogin: author.login,
    assignees: pr.assigneeKeys.map(person),
    requestedReviewers: pr.reviewerKeys.map(person),
    requestedReviewerGithubUserIds: pr.reviewerKeys.map(
      (key) => person(key).githubUserId
    ),
    reviews: reviews(pr),
    reviewDecision: reviewDecision(pr),
    checks: checkRuns(pr),
    comments: comments(pr),
    labels: pr.labels,
    head: { name: pr.headBranch, sha: shaOf(pr, 'head') },
    base: { name: pr.baseBranch, sha: shaOf(pr, 'base') },
    defaultBranch: 'main',
    githubCreatedAt: pr.createdAt,
    githubUpdatedAt: pr.updatedAt,
    mergedAt: pr.mergedAt,
    closedAt: pr.closedAt,
    mergedBy: pr.mergedByKey ? person(pr.mergedByKey) : null,
    closedBy: pr.status === 'closed' ? person(pr.authorKey) : null,
  };
}

function shaOf(pr: PullRequestRow, side: string) {
  let hash = 0;
  for (const char of `${pr.githubKey}:${side}`)
    hash = (Math.imul(hash, 31) + char.charCodeAt(0)) >>> 0;
  return hash.toString(16).padStart(8, '0').repeat(5);
}

function toGithubPullRequest(_store: DemoStore, pr: PullRequestRow) {
  return {
    githubKey: pr.githubKey,
    foreignEntityId: pr.id,
    number: pr.number,
    owner: pr.owner,
    repo: pr.repo,
    url: url(pr),
    displayName: `${pr.repo}#${pr.number}`,
    name: pr.title,
    status: pr.status,
    additions: pr.additions,
    deletions: pr.deletions,
    checks: checkRuns(pr),
    comments: comments(pr),
  };
}

setGithubPullRequestMapper(toGithubPullRequest);

function toEntity(pr: PullRequestRow, viewer: string): SoupEntity {
  return {
    __typename: 'GraphqlSoupForeignEntity',
    id: pr.id,
    entityType: 'FOREIGN_ENTITY',
    displayName: pr.title,
    name: pr.title,
    foreignEntityId: pr.githubKey,
    foreignEntitySource: 'github_pull_request',
    storedForId: viewer,
    storedForAuthEntity: viewer,
    sourceMetadata: enrichedMetadata(pr),
    createdAt: pr.createdAt,
    updatedAt: pr.updatedAt,
    metadata: {
      ownerId: viewer,
      ownerType: 'USER',
      createdAt: pr.createdAt,
      updatedAt: pr.updatedAt,
      viewedAt: null,
      deletedAt: null,
    },
    properties: [],
    notifications: [],
    isFavorited: false,
    viewerPermission: {
      __typename: 'GraphqlAccessLevelPermission',
      accessLevel: 'VIEW',
    },
    activity: [],
    frecencyScore: null,
    cacheProjection: null,
  };
}

function prOf(entity: SoupEntity): PullRequestRow | undefined {
  return (entity as { __pr?: PullRequestRow }).__pr;
}

function involves(pr: PullRequestRow, githubId: string) {
  return enrichedMetadata(pr).participantGithubUserIds.includes(githubId);
}

/** One `GraphqlGithubPullRequestLiteral`. */
function prLiteral(pr: PullRequestRow, key: string, value: unknown): boolean {
  const meta = enrichedMetadata(pr);
  switch (key) {
    case 'status':
      return pr.status === String(value).toLowerCase();
    case 'repositoryId':
      return pr.repositoryId === value;
    case 'author':
      return String(meta.authorId) === value;
    case 'assignee':
      return meta.assignees.some((entry) => entry.githubUserId === value);
    case 'label':
      return pr.labels.some(
        (label) => label.name.toLowerCase() === String(value).toLowerCase()
      );
    case 'reviewRequested':
      return (
        meta.requestedReviewerGithubUserIds.includes(String(value)) &&
        !meta.reviews.some((review) => review.reviewerGithubUserId === value)
      );
    case 'reviewedBy':
      return meta.reviews.some(
        (review) => review.reviewerGithubUserId === value
      );
    case 'involves':
      return involves(pr, String(value));
    case 'draft':
      return pr.draft === value;
    case 'reviewStatus': {
      const decision = meta.reviewDecision;
      return (
        (
          {
            NONE: decision === null,
            REQUIRED: decision === 'review_required',
            APPROVED: decision === 'approved',
            CHANGES_REQUESTED: decision === 'changes_requested',
          } as Record<string, boolean>
        )[String(value)] ?? true
      );
    }
    default:
      return true;
  }
}

type Expr = {
  and?: { left: Expr; right: Expr } | null;
  or?: { left: Expr; right: Expr } | null;
  not?: Expr | null;
  literal?: Record<string, unknown> | null;
};

function evaluate(expr: Expr | null | undefined, pr: PullRequestRow): boolean {
  if (!expr) return true;
  if (expr.and)
    return evaluate(expr.and.left, pr) && evaluate(expr.and.right, pr);
  if (expr.or) return evaluate(expr.or.left, pr) || evaluate(expr.or.right, pr);
  if (expr.not) return !evaluate(expr.not, pr);
  if (expr.literal) {
    const [key, value] =
      Object.entries(expr.literal).find(
        ([, entry]) => entry !== null && entry !== undefined
      ) ?? [];
    return key === undefined ? true : prLiteral(pr, key, value);
  }
  return true;
}

registerSoupEntity(
  'FOREIGN_ENTITY',
  {
    filterKey: 'foreignEntityFilter',
    list: (context) =>
      pullRequestsTable(context.store)
        .list()
        .map((pr) =>
          Object.assign(toEntity(pr, context.viewerId), { __pr: pr })
        ),
    literals: {
      foreignEntitySource: (entity, value) =>
        entity.foreignEntitySource === value,
      foreignEntityId: (entity, value) => entity.foreignEntityId === value,
      includesMe: (entity, value) => {
        const pr = prOf(entity);
        return pr ? involves(pr, VIEWER_GITHUB_ID) === Boolean(value) : false;
      },
    },
    matches: (entity, filters) => {
      const pr = prOf(entity);
      if (!pr || !isRecord(filters)) return true;
      return evaluate(
        filters.githubPullRequestFilter as Expr | null | undefined,
        pr
      );
    },
  },
  { owner: OWNER }
);

function byKey(store: DemoStore, owner: string, repo: string, number: number) {
  return pullRequestsTable(store).list(
    (pr) => pr.owner === owner && pr.repo === repo && pr.number === number
  )[0];
}

function unifiedPatch(pr: PullRequestRow) {
  return pr.files
    .map((file) => {
      const from = file.status === 'added' ? '/dev/null' : `a/${file.path}`;
      const to = file.status === 'deleted' ? '/dev/null' : `b/${file.path}`;
      return `diff --git a/${file.path} b/${file.path}\n--- ${from}\n+++ ${to}\n${file.patch}`;
    })
    .join('\n');
}

defineRoutes(
  'dss',
  (r) => {
    r.get('/github_pull_requests/facets', (ctx) => {
      const prs = pullRequestsTable(ctx.store).list();
      const count = <T extends string>(values: T[]) => {
        const counts = new Map<T, number>();
        for (const value of values)
          counts.set(value, (counts.get(value) ?? 0) + 1);
        return [...counts.entries()].sort((a, b) => b[1] - a[1]);
      };
      return {
        repositories: count(
          prs.map((pr) => `${pr.repositoryId}|${pr.owner}/${pr.repo}`)
        ).map(([key, n]) => {
          const [repositoryId, repository] = key.split('|');
          return { repositoryId, repository, count: n };
        }),
        authors: count(prs.map((pr) => pr.authorKey)).map(([key, n]) => ({
          ...person(key),
          count: n,
        })),
        assignees: count(prs.flatMap((pr) => pr.assigneeKeys)).map(
          ([key, n]) => ({ ...person(key), count: n })
        ),
        labels: count(
          prs.flatMap((pr) =>
            pr.labels.map((label) => `${label.name}|${label.color}`)
          )
        ).map(([key, n]) => {
          const [name, color] = key.split('|');
          return { name, color, count: n };
        }),
      };
    });

    r.get('/github_pull_requests/:id', (ctx) => {
      const pr = pullRequestsTable(ctx.store).get(ctx.params.id ?? '');
      return pr
        ? storedPullRequest(pr)
        : status(404, { message: 'Pull request not found' });
    });

    r.get('/github_pull_requests/:id/changes', (ctx) => {
      const pr = pullRequestsTable(ctx.store).get(ctx.params.id ?? '');
      if (!pr) return status(404, { message: 'Pull request not found' });
      if (!pr.files.length) {
        return {
          error:
            ctx.locale === 'de'
              ? 'Für diesen Pull Request liegen keine Änderungen vor.'
              : 'This pull request has no changes.',
        };
      }
      return {
        changeset: {
          id: `${pr.id}:${pr.updatedAt}`,
          additions: pr.additions,
          deletions: pr.deletions,
          base: { name: pr.baseBranch, sha: shaOf(pr, 'base') },
          head: { name: pr.headBranch, sha: shaOf(pr, 'head') },
          capturedAt: pr.updatedAt,
          files: pr.files.map((file) => ({
            path: file.path,
            additions: file.additions,
            deletions: file.deletions,
            kind: file.status ?? 'modified',
            binary: false,
            patchOmitted: false,
          })),
          patchBytes: unifiedPatch(pr).length,
          repository: `https://github.example/${pr.owner}/${pr.repo}`,
          source: 'github_pull_request',
          truncated: false,
        },
      };
    });

    r.get('/github_pull_requests/:id/changes/patch', (ctx) => {
      const pr = pullRequestsTable(ctx.store).get(ctx.params.id ?? '');
      return pr
        ? { patch: unifiedPatch(pr) }
        : status(404, { message: 'Pull request not found' });
    });

    r.get('/foreign_entity/by_source/:source/*rest', (ctx) => {
      const key = ctx.params.rest ?? '';
      const pr = pullRequestsTable(ctx.store).list(
        (candidate) => candidate.githubKey === key
      )[0];
      if (!pr) return status(404, { message: 'not found' });
      return foreignEntity(pr, viewerId(ctx));
    });

    r.get('/foreign_entity/:id', (ctx) => {
      const pr = pullRequestsTable(ctx.store).get(ctx.params.id ?? '');
      return pr
        ? foreignEntity(pr, viewerId(ctx))
        : status(404, { message: 'not found' });
    });
  },
  OWNER
);

function foreignEntity(pr: PullRequestRow, viewer: string) {
  return {
    id: pr.id,
    foreign_entity_id: pr.githubKey,
    foreign_entity_source: 'github_pull_request',
    stored_for_id: viewer,
    stored_for_auth_entity: viewer,
    metadata: enrichedMetadata(pr),
    created_at: pr.createdAt,
    updated_at: pr.updatedAt,
  };
}

defineRoutes(
  'auth',
  (r) => {
    r.post('/github_pull_requests/enrich', async (ctx) => {
      const body = (await ctx.json<Record<string, unknown>>()) ?? {};
      const keys = asArray(
        (body.githubKeys ?? body.pullRequests ?? []) as unknown[]
      );
      return {
        pullRequests: keys.flatMap((entry) => {
          const key =
            typeof entry === 'string'
              ? entry
              : isRecord(entry)
                ? String(
                    entry.githubKey ??
                      `${entry.owner}/${entry.repo}/pull/${entry.number}`
                  )
                : '';
          const pr = pullRequestsTable(ctx.store).list(
            (candidate) => candidate.githubKey === key
          )[0];
          return pr ? [enrichedMetadata(pr)] : [];
        }),
      };
    });

    r.post('/github_pull_requests/merge', async (ctx) => {
      const body = (await ctx.json<{
        owner: string;
        repo: string;
        number: number;
      }>())!;
      const pr = byKey(ctx.store, body.owner, body.repo, body.number);
      if (!pr) return status(404, { message: 'Pull request not found' });
      if (pr.status !== 'open' || pr.draft) {
        return status(409, {
          message:
            ctx.locale === 'de'
              ? 'Dieser Pull Request kann nicht zusammengeführt werden.'
              : 'This pull request cannot be merged.',
        });
      }
      const now = new Date().toISOString();
      const next = pullRequestsTable(ctx.store).update(pr.id, {
        status: 'merged',
        mergedAt: now,
        closedAt: now,
        updatedAt: now,
        mergedByKey: 'lena',
      })!;
      for (const taskId of next.taskIds) {
        recordActivity(ctx.store, {
          actorId: viewerId(ctx),
          entityType: 'DOCUMENT',
          entityId: taskId,
          action: { __typename: 'GraphqlActivityEdited', nothing: true },
        });
      }
      return {
        message: 'Pull Request successfully merged',
        sha: shaOf(next, 'merge'),
        pullRequest: enrichedMetadata(next),
      };
    });

    r.post('/github_pull_requests/draft', async (ctx) => {
      const body = (await ctx.json<{
        owner: string;
        repo: string;
        number: number;
        draft: boolean;
      }>())!;
      const pr = byKey(ctx.store, body.owner, body.repo, body.number);
      if (!pr) return status(404, { message: 'Pull request not found' });
      const next = pullRequestsTable(ctx.store).update(pr.id, {
        draft: Boolean(body.draft),
        updatedAt: new Date().toISOString(),
      })!;
      return { draft: next.draft, pullRequest: enrichedMetadata(next) };
    });

    r.post('/github_pull_requests/state', async (ctx) => {
      const body = (await ctx.json<{
        owner: string;
        repo: string;
        number: number;
        state: 'open' | 'closed';
      }>())!;
      const pr = byKey(ctx.store, body.owner, body.repo, body.number);
      if (!pr) return status(404, { message: 'Pull request not found' });
      const now = new Date().toISOString();
      const next = pullRequestsTable(ctx.store).update(pr.id, {
        status: body.state === 'closed' ? 'closed' : 'open',
        closedAt: body.state === 'closed' ? now : null,
        updatedAt: now,
      })!;
      return { state: body.state, pullRequest: enrichedMetadata(next) };
    });

    r.post('/github_pull_requests/mergeability', async (ctx) => {
      const body =
        (await ctx.json<{
          pullRequests?: { owner: string; repo: string; number: number }[];
        }>()) ?? {};
      return {
        pullRequests: asArray(body.pullRequests).flatMap((entry) => {
          const pr = byKey(ctx.store, entry.owner, entry.repo, entry.number);
          if (!pr) return [];
          const conflicting = pr.labels.some(
            (label) => label.name === 'konflikt' || label.name === 'conflict'
          );
          return [
            {
              ...entry,
              mergeability:
                pr.status !== 'open'
                  ? 'unknown'
                  : conflicting
                    ? 'conflicting'
                    : 'mergeable',
            },
          ];
        }),
      };
    });
  },
  OWNER
);

export { text };

// GitHub avatars, by login (`https://github.com/<login>.png`) and by account
// id (`https://avatars.githubusercontent.com/u/<id>`): the team's pictures,
// and initials for bots.
function githubAvatar(
  entry: (typeof GITHUB_PEOPLE)[string] | undefined,
  fallback: string
) {
  const person = entry?.userKey
    ? DEMO_PEOPLE.find((candidate) => candidate.key === entry.userKey)
    : undefined;
  const label = (entry?.login ?? fallback).replace(/[-_[\]]+/g, ' ').trim();
  const url = person?.avatarUrl ?? initialsAvatar(label || 'GitHub');
  const svg = decodeURIComponent(
    url.replace(/^data:image\/svg\+xml;charset=utf-8,/, '')
  );
  return bytes(svg, 'image/svg+xml');
}

defineExternalRoutes('github.com', (r) => {
  r.get('/:file', (ctx) => {
    const login = (ctx.params.file ?? '').replace(/\.png$/, '');
    const entry = Object.values(GITHUB_PEOPLE).find(
      (candidate) =>
        candidate.login === login ||
        candidate.login.replace('[bot]', '') === login
    );
    return githubAvatar(entry, login);
  });
});

defineExternalRoutes('avatars.githubusercontent.com', (r) => {
  r.get('/u/:id', (ctx) => {
    const entry = Object.values(GITHUB_PEOPLE).find(
      (candidate) => String(candidate.id) === ctx.params.id
    );
    return githubAvatar(entry, 'GitHub');
  });
});
