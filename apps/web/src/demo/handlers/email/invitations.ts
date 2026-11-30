/**
 * Calendar invitations inside mail: `GET /email/threads/{id}/calendar-invitations`
 * resolves each invitation a thread carries against the calendar, so the card
 * offers Yes / Maybe / No, "Open in calendar" and "View your day". The
 * calendar lives in the calendar domain's store (`cal_events`); invitations
 * whose event is there resolve to it, so an RSVP from the mail card changes
 * the same event the calendar shows. Anything else says why actions are
 * missing (`unavailable`, `cancelled`).
 */
import type { DemoCtx } from '../../runtime/router';
import { ids } from '../../store/ids';
import type { DemoStore } from '../../store/store';
import { currentUser } from '../auth/model';
import { type EmailThreadRow, emailTables, threadMessages } from './model';

/** The calendar event (`calendar-event:<key>`) each invitation's uid points at. */
export const INVITATION_EVENTS: Readonly<Record<string, string>> = {
  'hofmann-workshop': 'hofmann-onsite',
  'moser-termin': 'tax-advisor',
  'donautal-call': 'donautal-offer',
  'bewerbung-hammerl': 'interview-frontend',
  'sprint-review': 'sprint-review',
  'nordlicht-demo': 'nordlicht-intro',
  'messe-aufbau': 'fair-setup',
  'jour-fixe': 'jour-fixe',
  'messe-sync': 'fair-planning-review',
};

/** The calendar domain's events table. */
export const CALENDAR_EVENTS_TABLE = 'cal_events';

export function calendarEventIdFor(uid: string): string | undefined {
  const key = INVITATION_EVENTS[uid.split('@')[0] ?? ''];
  return key ? ids.uuid(`calendar-event:${key}`) : undefined;
}

type Snapshot = {
  id: string;
  uid: string;
  method: string;
};

type CalendarModel = typeof import('../calendar-contacts-crm/calendar/model');

let calendarModel: Promise<CalendarModel | undefined> | undefined;

/** The calendar domain's converters, when that domain is there. */
function loadCalendarModel(): Promise<CalendarModel | undefined> {
  calendarModel ??= import('../calendar-contacts-crm/calendar/model').catch(
    (error: unknown) => {
      console.warn('[demo] email: calendar model unavailable', error);
      return undefined;
    }
  );
  return calendarModel;
}

function viewer(ctx: DemoCtx) {
  const user = currentUser(ctx);
  if (!user) return undefined;
  return {
    userId: user.id,
    email: user.email.toLowerCase(),
    name: `${user.firstName} ${user.lastName}`.trim(),
    avatarUrl: user.avatarUrl ?? '',
  };
}

function eventRow(store: DemoStore, eventId: string) {
  return store.table<{ id: string } & Record<string, unknown>>(CALENDAR_EVENTS_TABLE).get(eventId);
}

export async function invitationResolutions(
  ctx: DemoCtx,
  thread: EmailThreadRow
): Promise<Record<string, unknown>> {
  const snapshots = threadMessages(ctx.store, thread.id).flatMap(
    (message) => message.calendarInvitations as Snapshot[]
  );
  if (!snapshots.length) return {};
  const model = await loadCalendarModel();
  const who = viewer(ctx);
  const link = emailTables(ctx.store).links.get(thread.linkId);
  const respondingEmail = link?.email_address ?? who?.email ?? '';
  const result: Record<string, unknown> = {};

  for (const snapshot of snapshots) {
    if (snapshot.method === 'cancel') {
      result[snapshot.id] = { kind: 'cancelled' };
      continue;
    }
    const eventId = calendarEventIdFor(snapshot.uid);
    const row = eventId ? eventRow(ctx.store, eventId) : undefined;
    if (!row || !model || !who) {
      result[snapshot.id] = { kind: 'unavailable' };
      continue;
    }
    try {
      const calendarRow = row as unknown as Parameters<CalendarModel['toCalendarEvent']>[0];
      const now = Date.now();
      const occurrences = model.occurrencesOf(calendarRow, now - 30 * 86_400_000, now + 120 * 86_400_000);
      const upcoming =
        occurrences.find((candidate) => model.timingEndMs(candidate.timing) >= now) ??
        occurrences.at(-1);
      if (!upcoming) {
        result[snapshot.id] = { kind: 'unavailable' };
        continue;
      }
      const item = model.toOccurrenceItem(calendarRow, upcoming, who);
      const attendee = item.event.attendees?.some(
        (candidate: { email?: string }) =>
          candidate.email?.toLowerCase() === respondingEmail.toLowerCase()
      );
      result[snapshot.id] = {
        kind: 'resolved',
        event: item.event,
        occurrence: item.occurrence,
        can_join: Boolean(item.event.conferenceUrl),
        can_respond: snapshot.method === 'request' && Boolean(attendee),
        is_stale: false,
        responding_email: respondingEmail,
      };
    } catch (error) {
      console.warn('[demo] email: invitation not resolved', error);
      result[snapshot.id] = { kind: 'unavailable' };
    }
  }
  return result;
}
