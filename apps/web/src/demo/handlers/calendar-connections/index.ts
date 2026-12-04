/**
 * Calendar accounts connected in the demo (Settings → Calendar → Connect
 * account, or Settings → Email): the app's own flow runs unchanged. `POST
 * /auth/link/gmail|outlook` (`handlers/auth/integrations.ts`) sends it to the
 * simulated provider sign-in, which returns to `/inbox-link-callback`; `POST
 * /email/init` here makes the inbox and, when calendar access was granted,
 * runs the first sync (`booking/connections/sync.ts`). Turning a calendar off
 * or removing the inbox removes what the account brought. The demo controls
 * show the Sync-Protokoll.
 */
import type { Link } from '@service-email/generated/schemas/link';
import { isSimulatorFrame, startBookingBridge } from '../../booking/bridge';
import {
  accountCalendars,
  connectedAccounts,
  disconnectAccount,
  importAccount,
} from '../../booking/connections/sync';
import { followSimulatorPath } from '../../booking/frame-path';
import { announceSimulatorFrameReady } from '../../booking/frame-ready';
import { refreshBookingViews } from '../../booking/refresh';
import { noContent, status } from '../../runtime/reply';
import { defineRoutes } from '../../runtime/router';
import { scheduleDemoEvent } from '../../runtime/timing';
import { EMAIL_LINKS_TABLE } from '../../seed/auth';
import { registerLoadHook } from '../../store/hooks';
import type { DemoStore } from '../../store/store';
import {
  type DemoPendingEmailLink,
  PENDING_EMAIL_LINKS_KV,
} from '../auth/integrations';
import { currentUser } from '../auth/model';
// The Sync-Protokoll section of the demo controls.
import '../../booking/connections/panel';

type LinkRow = Link & { id: string };

function linksTable(store: DemoStore) {
  return store.table<LinkRow>(EMAIL_LINKS_TABLE);
}

/** How long the provider takes to hand over the first events. */
const FIRST_SYNC_MS = 1200;

defineRoutes(
  'email',
  (r) => {
    // Completes an inbox link started with POST /auth/link/gmail|outlook, or
    // the first link of a new account (its own address). Takes over the boot
    // placeholder of the same route.
    r.post('/email/init', (ctx) => {
      const user = currentUser(ctx);
      if (!user) return status(401, { error: 'unauthorized' });
      const linkId = ctx.query.get('link_id');
      const pending =
        ctx.store.kv.get<DemoPendingEmailLink[]>(PENDING_EMAIL_LINKS_KV) ?? [];
      const started = pending.find((link) => link.id === linkId);
      const existing = linksTable(ctx.store).list(
        (link) => link.macro_id === user.id
      );
      const dropPending = () =>
        ctx.store.kv.set(
          PENDING_EMAIL_LINKS_KV,
          pending.filter((link) => link.id !== linkId)
        );

      if (!started && existing.length) {
        return status(400, {
          code: 'ALREADY_INITIALIZED',
          message: 'Already initialized',
        });
      }
      const email = (started?.email ?? user.email).toLowerCase();
      const sameAddress = existing.find(
        (link) =>
          link.email_address.toLowerCase() === email && link.id !== started?.id
      );
      if (started && sameAddress) {
        dropPending();
        return status(400, {
          code: 'ALREADY_INITIALIZED',
          message: 'Already initialized',
        });
      }

      const now = ctx.now().toISOString();
      const id = started?.id ?? ctx.ids.uuid(`email-link:${user.id}`);
      const previous = linksTable(ctx.store).get(id);
      const calendar = started ? started.calendar !== false : true;
      linksTable(ctx.store).upsert({
        ...(previous ?? {}),
        id,
        macro_id: user.id,
        email_address: email,
        fusionauth_user_id:
          previous?.fusionauth_user_id ?? ctx.ids.uuid(`fusionauth:${email}`),
        is_primary: previous?.is_primary ?? existing.length === 0,
        provider: started?.provider ?? previous?.provider ?? 'GMAIL',
        is_sync_active: true,
        sync_status: 'UP_TO_DATE',
        needs_reauth: false,
        needs_calendar_permission: calendar
          ? false
          : (previous?.needs_calendar_permission ?? true),
        calendar_disabled: calendar
          ? false
          : (previous?.calendar_disabled ?? false),
        has_calendar_data: calendar || (previous?.has_calendar_data ?? false),
        photo_url: previous?.photo_url ?? null,
        settings: previous?.settings ?? { signature: null },
        created_at: previous?.created_at ?? now,
        updated_at: now,
      });
      dropPending();

      // Seeded calendars (the viewer's own work account) are already there.
      const seeded =
        accountCalendars(ctx.store, email).length > 0 &&
        !connectedAccounts(ctx.store)[id];
      if (started && calendar && !seeded && !connectedAccounts(ctx.store)[id]) {
        const store = ctx.store;
        const provider = started.provider;
        // The provider's first sync lands a moment after the callback.
        scheduleDemoEvent(FIRST_SYNC_MS, () => {
          importAccount(store, { linkId: id, provider, email });
          refreshBookingViews(store);
        });
      }
      return { link_id: id };
    });

    // Settings → Calendar → Disconnect: the inbox stays, its calendar sync
    // stops (`followLinkChanges` removes what the account brought) and its
    // row offers "Connect calendar" again, as the backend answers it.
    r.delete('/email/links/:linkId/calendar', (ctx) => {
      const user = currentUser(ctx);
      if (!user) return status(401, { error: 'unauthorized' });
      const link = linksTable(ctx.store).get(ctx.params.linkId ?? '');
      if (!link || link.macro_id !== user.id)
        return status(404, { error: 'not found' });
      linksTable(ctx.store).update(link.id, {
        calendar_disabled: true,
        needs_calendar_permission: true,
        has_calendar_data: false,
        updated_at: ctx.now().toISOString(),
      });
      return noContent();
    });

    // Removing an inbox the visitor connected. The seeded primary inbox
    // stays: the rest of the demo world hangs off it.
    r.delete('/email/links/:linkId', (ctx) => {
      const user = currentUser(ctx);
      if (!user) return status(401, { error: 'unauthorized' });
      const link = linksTable(ctx.store).get(ctx.params.linkId ?? '');
      if (!link || link.macro_id !== user.id)
        return status(404, { error: 'not found' });
      if (link.is_primary)
        return status(400, {
          code: 'PRIMARY_LINK',
          message: 'The primary inbox cannot be removed',
        });
      linksTable(ctx.store).remove(link.id);
      return noContent();
    });
  },
  'calendar-connections'
);

/** Removes an account's calendars once its calendar is turned off or its inbox removed. */
function followLinkChanges(store: DemoStore): void {
  store.on((change) => {
    if (change.table !== EMAIL_LINKS_TABLE) return;
    if (!connectedAccounts(store)[change.id]) return;
    const link = linksTable(store).get(change.id);
    if (link && !link.calendar_disabled) return;
    queueMicrotask(() => {
      if (!connectedAccounts(store)[change.id]) return;
      disconnectAccount(store, change.id);
      refreshBookingViews(store);
    });
  });
}

registerLoadHook(followLinkChanges);

// A booking simulator frame shares its writes with the page around it,
// follows the booking link the page chooses and tells it when it has
// loaded, so the next frame can start.
registerLoadHook((store) => {
  if (!isSimulatorFrame()) return;
  startBookingBridge(store, () => refreshBookingViews(store));
  followSimulatorPath();
  announceSimulatorFrameReady();
});
