/**
 * Availability (`GET /availability` on DSS): what each colleague has said
 * about being interrupted.
 *
 * The rules live in `features/availability/core/status.ts`, and each is
 * applied where its knowledge is:
 *
 * - Expiry is the reader's: it has the clock, so a status that runs out
 *   while the page is open goes quiet without a request.
 * - The room rule is the server's: only it knows every running call, so
 *   someone sitting in one is left out of this list entirely. Their status
 *   is kept and comes back the moment they leave the room.
 *
 * Setting a status is not answered here yet: nothing in the app sets one, and
 * the seeded statuses are what the surfaces read.
 */

import { defineRoutes } from '../../runtime/router';
import { type AvailabilityRow, commsTables } from './model';

const OWNER = 'channels-calls-notifications';

function apiStatus(row: AvailabilityRow) {
  return {
    userId: row.id,
    kind: row.kind,
    until: row.until,
    note: row.note,
    setAt: row.setAt,
  };
}

defineRoutes(
  'dss',
  (r) => {
    r.get('/availability', (ctx) => {
      const tables = commsTables(ctx.store);
      // Rule 3: a person in a running room is plainly there, so no status
      // of theirs is reported while they sit in it.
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
  },
  OWNER
);
