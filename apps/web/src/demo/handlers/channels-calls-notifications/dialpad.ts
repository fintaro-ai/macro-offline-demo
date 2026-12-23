/**
 * Dialpad call sync (`/cognition/integrations/dialpad/connection…`), the
 * original Settings → Integrations row working offline. Connecting opens
 * the simulated consent page (`#/demo-sign-in?connect=dialpad`, in the tab
 * the app reserves for Macro Connect); the page records the visitor's answer
 * in localStorage, because it runs in its own tab with its own copy of the
 * demo world. The app's `complete` poll reads it here, connects the line and
 * imports the phone calls the backfill covers into Calls, as the server does.
 * Disconnecting keeps the imported calls.
 */
import { fireAndForget } from '@core/util/fireAndForget';
import type { DialpadBackfill } from '@service-cognition/generated/schemas/dialpadBackfill';
import { match } from 'ts-pattern';
import { DEMO_SIGN_IN_PATH } from '../../booking/connections/paths';
import { demoAppUrl } from '../../runtime/app-url';
import { noContent } from '../../runtime/reply';
import { defineRoutes } from '../../runtime/router';
import {
  DIALPAD_DEMO_LINE,
  dialpadCallId,
  dialpadCallRow,
  dialpadCalls,
  dialpadCallsSince,
} from '../../seed/channels-calls-notifications/dialpad';
import { DEMO_PACK } from '../../seed/world';
import { ids } from '../../store/ids';
import type { DemoStore } from '../../store/store';
import { type CallRow, COMMS_KV, commsTables, viewerId } from './model';

export type DialpadSync = {
  state: 'not_connected' | 'connecting' | 'connected';
  /** The connected business line, named in imported calls' summaries. */
  line: string | null;
  connectedAt: string | null;
  lastSyncedAt: string | null;
  /** The pending connect the consent page answers. */
  enrollmentId: string | null;
  backfill: DialpadBackfill | null;
};

/** The consent page's answer for an enrollment: `allowed:<line>` or `cancelled`. */
export const DIALPAD_CONSENT_KEY_PREFIX = 'macro-demo:dialpad-consent:';

const DAY_MS = 86_400_000;

const NOT_CONNECTED: DialpadSync = {
  state: 'not_connected',
  line: null,
  connectedAt: null,
  lastSyncedAt: null,
  enrollmentId: null,
  backfill: null,
};

export function dialpadSync(store: DemoStore): DialpadSync {
  return store.kv.get<DialpadSync>(COMMS_KV.dialpad) ?? NOT_CONNECTED;
}

function setSync(store: DemoStore, next: DialpadSync): DialpadSync {
  store.kv.set(COMMS_KV.dialpad, next);
  return next;
}

function connectionResponse(sync: DialpadSync) {
  return {
    state: sync.state,
    issue: null,
    lastSyncedAt: sync.state === 'connected' ? sync.lastSyncedAt : null,
  };
}

function readConsent(enrollmentId: string): string | null {
  try {
    return localStorage.getItem(DIALPAD_CONSENT_KEY_PREFIX + enrollmentId);
  } catch {
    return null;
  }
}

function forgetConsent(enrollmentId: string): void {
  try {
    localStorage.removeItem(DIALPAD_CONSENT_KEY_PREFIX + enrollmentId);
  } catch {
    // Storage blocked: the key was never readable either.
  }
}

/** How far back a connect imports; `none` imports only calls from now on. */
function backfillDays(backfill: DialpadBackfill | null): number {
  return match(backfill)
    .with('week', () => 7)
    .with('month', () => 30)
    .with('quarter', () => 90)
    .with('none', null, () => 0)
    .exhaustive();
}

function insertCall(store: DemoStore, row: CallRow): CallRow {
  const calls = commsTables(store).calls;
  if (calls.get(row.id)) return calls.get(row.id)!;
  calls.insert(row);
  return row;
}

/**
 * Imports the past calls the backfill covers that are not in Calls yet, as
 * the server's backfill does. Returns how many it imported.
 */
export function importDialpadBackfill(
  store: DemoStore,
  backfill: DialpadBackfill | null,
  line: string,
  now = new Date()
): number {
  const days = backfillDays(backfill);
  if (!days) return 0;
  const since = new Date(now.getTime() - days * DAY_MS).toISOString();
  let imported = 0;
  for (const spec of dialpadCallsSince(since, now, DEMO_PACK)) {
    if (commsTables(store).calls.get(dialpadCallId(ids, spec.key))) continue;
    insertCall(
      store,
      dialpadCallRow(spec, {
        ids,
        locale: store.locale,
        now,
        viewer: viewerId(store),
        line,
      })
    );
    imported += 1;
  }
  return imported;
}

/**
 * A phone call that just ended on the connected line, imported now (the
 * demo controls' "new phone call"). Callers take turns; each import is a
 * new call. Undefined while Dialpad is not connected.
 */
export function importLiveDialpadCall(
  store: DemoStore,
  now = new Date()
): CallRow | undefined {
  const sync = dialpadSync(store);
  if (sync.state !== 'connected') return undefined;
  const live = dialpadCalls(DEMO_PACK).filter(
    (spec) => spec.direction === 'inbound' && !spec.unlisted
  );
  const count = commsTables(store).calls.list(
    (call) => call.provider === 'dialpad'
  ).length;
  const spec = live[count % live.length]!;
  const startedAt = new Date(
    now.getTime() - (spec.minutes + 1) * 60_000
  ).toISOString();
  const row = insertCall(
    store,
    dialpadCallRow(spec, {
      ids,
      locale: store.locale,
      now,
      viewer: viewerId(store),
      line: sync.line ?? DIALPAD_DEMO_LINE,
      id: ids.fresh(),
      startedAt,
    })
  );
  setSync(store, { ...sync, lastSyncedAt: now.toISOString() });
  return row;
}

/**
 * The Calls lists read again, so backfilled calls show at once: the demo
 * backend has no Soup push for rows it writes itself, and a cached list
 * would otherwise keep its old rows until a reload. Loaded lazily: it
 * reaches app modules.
 */
async function refreshCallLists(): Promise<void> {
  const { invalidateAllSoup } = await import('@queries/soup/normalized-cache');
  invalidateAllSoup();
}

/** Finishes a pending connect once the consent page answered. */
export function completeDialpadConnect(
  store: DemoStore,
  now = new Date()
): DialpadSync {
  const sync = dialpadSync(store);
  if (sync.state !== 'connecting' || !sync.enrollmentId) return sync;
  const answer = readConsent(sync.enrollmentId);
  if (!answer) return sync;
  forgetConsent(sync.enrollmentId);
  if (!answer.startsWith('allowed:')) return setSync(store, NOT_CONNECTED);
  const line = answer.slice('allowed:'.length).trim() || DIALPAD_DEMO_LINE;
  if (importDialpadBackfill(store, sync.backfill, line, now) > 0) {
    fireAndForget(refreshCallLists(), 'demo-dialpad');
  }
  return setSync(store, {
    state: 'connected',
    line,
    connectedAt: now.toISOString(),
    lastSyncedAt: now.toISOString(),
    enrollmentId: null,
    backfill: sync.backfill,
  });
}

defineRoutes(
  'cognition',
  (r) => {
    r.get('/integrations/dialpad/connection', (ctx) =>
      connectionResponse(dialpadSync(ctx.store))
    );

    r.post('/integrations/dialpad/connection', async (ctx) => {
      const body = await ctx.json<{ backfill?: DialpadBackfill }>();
      const enrollmentId = ids.fresh();
      setSync(ctx.store, {
        ...dialpadSync(ctx.store),
        state: 'connecting',
        enrollmentId,
        backfill: body?.backfill ?? 'none',
      });
      return {
        connectUrl: demoAppUrl(
          `${DEMO_SIGN_IN_PATH}?connect=dialpad&enrollment=${encodeURIComponent(enrollmentId)}`
        ),
      };
    });

    r.post('/integrations/dialpad/connection/complete', (ctx) =>
      connectionResponse(completeDialpadConnect(ctx.store))
    );

    // Imported calls stay, as on the server.
    r.delete('/integrations/dialpad/connection', (ctx) => {
      setSync(ctx.store, NOT_CONNECTED);
      return noContent();
    });
  },
  'channels-calls-notifications'
);
