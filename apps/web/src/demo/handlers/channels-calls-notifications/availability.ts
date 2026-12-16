/**
 * Availability (`/availability` on DSS): what each colleague has said about
 * being interrupted, and the viewer's own setting.
 *
 * The rules live in `features/availability/core/status.ts`, and each is
 * applied where its knowledge is:
 *
 * - Expiry is the client's: it has the clock, so a status that runs out
 *   while the page is open goes quiet without a request.
 * - The room rule is the server's: only it knows every running call, so
 *   someone sitting in one is left out of this list entirely. Their status
 *   is kept and comes back the moment they leave the room.
 */

import { json, noContent } from '../../runtime/reply';
import { defineRoutes } from '../../runtime/router';
import { type AvailabilityRow, commsTables, nowIso } from './model';

const OWNER = 'channels-calls-notifications';

const KINDS = new Set<AvailabilityRow['kind']>([
  'free',
  'focus',
  'break',
  'dnd',
]);

function apiStatus(row: AvailabilityRow) {
  return {
    userId: row.id,
    kind: row.kind,
    until: row.until,
    note: row.note,
    setAt: row.setAt,
  };
}

/** A body the client may send; anything else is refused. */
type StatusBody = {
  kind?: unknown;
  until?: unknown;
  note?: unknown;
};

defineRoutes(
  'dss',
  (r) => {
    r.get('/availability', (ctx) => {
      const tables = commsTables(ctx.store);
      // Rule 3: a person in a running room is plainly there, so their
      // "do not disturb" is not reported while they sit in it.
      const inRoom = new Set<string>();
      for (const call of tables.calls.list((row) => row.isActive)) {
        for (const participant of call.participants)
          if (!participant.leftAt) inRoom.add(participant.userId);
        for (const userId of call.liveColleagues ?? []) inRoom.add(userId);
      }
      return {
        statuses: tables.availability
          .list((row) => !inRoom.has(row.id))
          .map(apiStatus)
          .sort((a, b) => a.userId.localeCompare(b.userId)),
      };
    });

    r.put('/availability', async (ctx) => {
      const viewer = ctx.store.session.signedIn
        ? ctx.store.session.userId
        : undefined;
      if (!viewer) return json({ error: 'not signed in' }, 401);
      const body = await ctx.json<StatusBody>();
      const kind = body.kind as AvailabilityRow['kind'];
      if (!KINDS.has(kind)) return json({ error: 'unknown kind' }, 400);
      const table = commsTables(ctx.store).availability;
      // `free` is the absence of a status, not a status of its own.
      if (kind === 'free') {
        if (table.get(viewer)) table.remove(viewer);
        return noContent();
      }
      const row: AvailabilityRow = {
        id: viewer,
        kind,
        until: typeof body.until === 'string' ? body.until : null,
        note: typeof body.note === 'string' && body.note ? body.note : null,
        setAt: nowIso(),
      };
      table.upsert(row);
      return apiStatus(row);
    });
  },
  OWNER
);
