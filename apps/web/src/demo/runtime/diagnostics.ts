/**
 * What the demo could not answer properly. The smoke check, the crawler and
 * domain agents read `window.__MACRO_DEMO__.unhandled` to find their gaps.
 */
export type DemoIssueKind =
  /** A REST request answered by a sample of its OpenAPI response schema. */
  | 'openapi-fallback'
  /** A request no route or OpenAPI operation knows: answered 404. */
  | 'not-found'
  /** A request to a third-party host: answered by a stub, never sent. */
  | 'external'
  /** A WebSocket or EventSource without a registered handler. */
  | 'socket'
  /** A GraphQL root field without a resolver: answered with empty defaults. */
  | 'graphql-default'
  /** A GraphQL operation that returned errors. */
  | 'graphql-error'
  /** A navigation, popup or media load to a host the demo blocked. */
  | 'blocked-navigation'
  /** A handler threw: answered 500. */
  | 'handler-error';

export type DemoIssue = {
  kind: DemoIssueKind;
  method: string;
  /** Normalized key: ids replaced by `{id}`, query dropped. */
  key: string;
  /** The first URL (or operation) seen for this key. */
  example: string;
  count: number;
  detail?: string;
};

export const DEMO_UNHANDLED: DemoIssue[] = [];

const BY_KEY = new Map<string, DemoIssue>();

const ID_SEGMENT =
  /^(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|\d+|[0-9a-f]{16,}|macro\|[^/]+)$/i;

/** `/dss/documents/9b1d…/permissions` → `/dss/documents/{id}/permissions`. */
export function normalizeIssuePath(pathname: string): string {
  return pathname
    .split('/')
    .map((segment) => {
      const decoded = safeDecode(segment);
      return ID_SEGMENT.test(decoded) ? '{id}' : segment;
    })
    .join('/');
}

function safeDecode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

/** Records one occurrence; the first one per key is logged. */
export function recordDemoIssue(
  kind: DemoIssueKind,
  method: string,
  key: string,
  example: string,
  detail?: string
): void {
  const id = `${kind} ${method} ${key}`;
  const existing = BY_KEY.get(id);
  if (existing) {
    existing.count += 1;
    return;
  }

  const issue: DemoIssue = { kind, method, key, example, count: 1, detail };
  BY_KEY.set(id, issue);
  DEMO_UNHANDLED.push(issue);
  console.warn('[demo] unhandled', kind, method, key, detail ?? '');
}

/** Forgets every recorded issue (the array keeps its identity). */
export function clearDemoIssues(): void {
  DEMO_UNHANDLED.length = 0;
  BY_KEY.clear();
}
