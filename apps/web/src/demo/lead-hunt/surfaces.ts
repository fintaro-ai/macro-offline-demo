/**
 * Which screen the lead-hunt scene shows when, and how it gets there: the
 * agent session, the Mail Drafts tab and the "Leads" database, as hash routes
 * of the demo router. Desktop shows the session on the left and the other
 * surface on the right (two split panes); a phone, and a kit that lays panes
 * out as floating windows, show one surface at a time.
 *
 * Spike S2 (do the two-pane routes work), result from the app's code, not yet
 * from a browser (no dev server was started for this package, see
 * `LAYOUT_NOTES`):
 * - Split panes are separated by `~` in the path (`/agents/~/home`,
 *   `/home/detail/document/~/settings?s0.home.tab=signal` in
 *   `list-nav.test.tsx`), so `/agents/<session id>/~/mail` is two panes.
 *   `/agents/<id>` is the legacy pair of the agent session route
 *   (`decodeLegacyPair` in `split-router/legacy-route.ts`).
 * - A pane's search is `s<pane index>.<namespace>.<field>` in the query
 *   (`parsePaneSearch`); Mail's tab is namespace `mail`, field `tab`, value
 *   `drafts` (`email-route.ts`, spike S4 in `email-surface.ts`). Mail in the
 *   right pane is pane 1, on a phone pane 0.
 * - The database opens at `/drive/shared/database/<id>` (what the agent
 *   scripts open) and, as a link target, at `/database/<id>` (spike S5 in
 *   `database-surface.ts`); the phone uses the link form.
 * - A kit with floating windows (`?demo-chrome=none&demo-layout=float`) would
 *   open the second route as a second window over the first, so there the
 *   one-surface sequence of the phone is used (the S2 fallback).
 */

import { waitFor } from '../live-edit/adapters/dom';
import { demoFrameFloating } from '../mode';
import { DATABASE_GRID_SELECTOR, databaseRoute } from './database-surface';
import type { LeadSurface } from './types';

/** What was verified about the layout, and what the browser gate still has to. */
export const LAYOUT_NOTES = {
  verifiedFromCode: [
    'split panes are separated by ~ in the hash path',
    '/agents/<id> is the agent session route',
    'pane search keys are s<pane>.<namespace>.<field>',
    'mail tab is s<pane>.mail.tab=drafts',
  ],
  toVerifyInBrowser: [
    'session left and Mail Drafts right at 1440x900 (and with a kit shell)',
    'replacing the right pane (Mail to database) keeps the left session mounted',
    'floating-window kits really open the second route as a window',
    'the database block mounts at /drive/shared/database/<id> and /database/<id>',
  ],
} as const;

export type SurfaceTarget = {
  touch: boolean;
  sessionId: string;
  databaseId: string;
  /** A kit with floating windows; read from the page when left out. */
  floating?: boolean;
};

/** Whether the surfaces are shown one at a time (phone, floating windows). */
export function showsOneSurface(target: SurfaceTarget): boolean {
  return target.touch || (target.floating ?? demoFrameFloating());
}

function sessionRoute(sessionId: string): string {
  return `/agents/${encodeURIComponent(sessionId)}`;
}

function mailRoute(pane: number): string {
  return `/mail?s${pane}.mail.tab=drafts`;
}

/** The hash route (no `#`) that shows `surface` for this run. */
export function routeFor(surface: LeadSurface, target: SurfaceTarget): string {
  const session = sessionRoute(target.sessionId);
  const single = showsOneSurface(target);

  if (surface === 'session') return session;

  if (surface === 'mail') {
    if (single) return mailRoute(0);
    const [mailPath = '', mailSearch = ''] = mailRoute(1).split('?');
    return `${session}/~${mailPath}?${mailSearch}`;
  }

  const database = databaseRoute({
    touch: single,
    databaseId: target.databaseId,
  });
  return single ? database : `${session}/~${database}`;
}

function splitRoute(route: string): { path: string; query: URLSearchParams } {
  const [path = '', search = ''] = route.split('?');
  return { path, query: new URLSearchParams(search) };
}

/**
 * Whether the page already shows exactly `route`: the same panes, and at
 * least the same search. Exact on the path (so the session alone replaces a
 * session with a second pane), a subset on the search (the router may add or
 * reorder keys), and no write when it matches, because the router may have
 * normalised the hash and writing the plain form again would navigate twice.
 */
export function isShown(route: string): boolean {
  const wanted = splitRoute(route);
  const current = splitRoute(location.hash.replace(/^#/, ''));
  if (current.path !== wanted.path) return false;

  return [...wanted.query].every(
    ([key, value]) => current.query.get(key) === value
  );
}

/**
 * Whether a phone shows the session. A touch layout is stacked, and the router
 * writes the session there as the agent block (`/agent/<id>`, singular), not as
 * the split route `/agents/<id>` this scene asks for, so either path counts.
 */
function phoneShowsSession(sessionId: string): boolean {
  const path = splitRoute(location.hash.replace(/^#/, '')).path;
  const id = encodeURIComponent(sessionId);
  return path === `/agent/${id}` || path === `/agents/${id}`;
}

/** What the page shows once `surface` is mounted. */
function mountedElement(
  surface: LeadSurface,
  touch: boolean
): HTMLElement | undefined {
  if (surface === 'session') {
    return (
      document.querySelector<HTMLElement>(
        '[data-agents-workspace][data-session="1"]'
      ) ??
      // The stacked agent block has no split workspace; its route is the proof.
      (touch ? document.body : undefined)
    );
  }
  if (surface === 'database') {
    return (
      document.querySelector<HTMLElement>(DATABASE_GRID_SELECTOR) ?? undefined
    );
  }
  // Mail is ready when its route is in: an empty Drafts tab has nothing else to find.
  return document.body;
}

/**
 * Shows `surface` and resolves when it is on screen. Rejects when the run
 * stops (`signal`) or the surface does not mount in time (the adapter
 * decides what that means for the run).
 */
export async function showSurface(
  surface: LeadSurface,
  target: SurfaceTarget,
  env: { signal: AbortSignal; timeoutMs?: number }
): Promise<void> {
  const route = routeFor(surface, target);
  const phoneSession = surface === 'session' && target.touch;
  const shown = () =>
    phoneSession ? phoneShowsSession(target.sessionId) : isShown(route);
  // Not `showRoute`: it treats `/agents/<id>` as shown while a second pane is
  // open and ignores the search, and this scene needs both to be exact.
  if (!shown()) location.hash = `#${route}`;

  await waitFor(() => shown() && mountedElement(surface, target.touch), {
    signal: env.signal,
    timeoutMs: env.timeoutMs ?? 20_000,
  });
}
