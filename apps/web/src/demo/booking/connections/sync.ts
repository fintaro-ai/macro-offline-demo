/**
 * The simulated provider sync for calendar accounts connected in the demo:
 * the first sync imports the account's calendars and events into the
 * calendar tables (so the calendar views show them and booking links stop
 * offering their busy times), later syncs apply the account's scripted
 * changes, and disconnecting removes everything the account brought. Every
 * step is written to the Sync-Protokoll (`SYNC_LOG_KV`), which the demo
 * controls show.
 */
import {
  type CalendarEventRow,
  type CalendarRow,
  type CalendarTiming,
  calendarsTable,
  defaultReminders,
  eventsTable,
  occurrencesOf,
  timingEndMs,
  timingStartMs,
} from '../../handlers/calendar-contacts-crm/calendar/model';
import { nudgeCalendar } from '../../handlers/calendar-contacts-crm/calendar/store';
import { viewerOf } from '../../handlers/calendar-contacts-crm/shared/people';
import {
  addDays,
  type DayNumber,
  mondayOf,
  todayIn,
} from '../../handlers/calendar-contacts-crm/shared/time';
import { ids } from '../../store/ids';
import type { DemoStore } from '../../store/store';
import { demoMeetingUrl } from '../../seed/calendar-contacts-crm/meeting-link';
import {
  accountTemplate,
  type ConnectedAccountTemplate,
  type ConnectedEventTemplate,
  type DemoProvider,
} from './accounts';

export const SYNC_LOG_KV = 'booking:sync-log';
export const CONNECTED_ACCOUNTS_KV = 'booking:connected-accounts';

/** At most this many log entries are kept, newest first. */
const LOG_LIMIT = 60;

/** How far ahead conflicts are looked for. */
const CONFLICT_DAYS = 21;

export type SyncLogKind =
  | 'connected'
  | 'imported'
  | 'updated'
  | 'unchanged'
  | 'conflicts'
  | 'disconnected';

export type SyncLogEntry = {
  id: string;
  at: string;
  linkId: string;
  provider: DemoProvider;
  email: string;
  kind: SyncLogKind;
  count: number;
  /** Event titles or "A ↔ B" pairs, in the world's language. */
  details: string[];
};

/** An account the demo connected, keyed by its inbox (email link) id. */
export type ConnectedAccountState = {
  linkId: string;
  provider: DemoProvider;
  email: string;
  connectedAt: string;
  lastSyncAt: string;
  /** How many of the template's scripted changes were applied. */
  deltasApplied: number;
};

export function connectedAccounts(
  store: DemoStore
): Record<string, ConnectedAccountState> {
  return (
    store.kv.get<Record<string, ConnectedAccountState>>(
      CONNECTED_ACCOUNTS_KV
    ) ?? {}
  );
}

export function syncLog(store: DemoStore): SyncLogEntry[] {
  return store.kv.get<SyncLogEntry[]>(SYNC_LOG_KV) ?? [];
}

function setAccount(store: DemoStore, state: ConnectedAccountState): void {
  store.kv.set(CONNECTED_ACCOUNTS_KV, {
    ...connectedAccounts(store),
    [state.linkId]: state,
  });
}

function log(
  store: DemoStore,
  entry: Omit<SyncLogEntry, 'id' | 'at'>,
  now: Date
): void {
  const next: SyncLogEntry = {
    ...entry,
    id: ids.fresh(),
    at: now.toISOString(),
  };
  store.kv.set(SYNC_LOG_KV, [next, ...syncLog(store)].slice(0, LOG_LIMIT));
}

/** Clears the protocol (the demo controls' "Clear" button). */
export function clearSyncLog(store: DemoStore): void {
  store.kv.set(SYNC_LOG_KV, []);
}

function calendarId(linkId: string, key: string): string {
  return ids.uuid(`connected-calendar:${linkId}:${key}`);
}

function eventId(linkId: string, key: string): string {
  return ids.uuid(`connected-event:${linkId}:${key}`);
}

/** The calendars an account brought (all of the viewer's with its address). */
export function accountCalendars(
  store: DemoStore,
  email: string
): CalendarRow[] {
  const address = email.toLowerCase();
  const viewer = viewerOf(store);
  return calendarsTable(store).list(
    (row) =>
      row.emailAddress === address && (!viewer || row.ownerId === viewer.userId)
  );
}

function timingOf(
  template: ConnectedEventTemplate,
  monday: DayNumber,
  timeZone: string
): CalendarTiming {
  const startDay = addDays(monday, template.week * 7 + template.weekday - 1);
  if (template.days) {
    return {
      allDay: true,
      startDay,
      endDay: addDays(startDay, template.days),
      startTime: '00:00',
      endTime: '00:00',
      timeZone,
    };
  }
  return {
    allDay: false,
    startDay,
    endDay: startDay,
    startTime: template.start ?? '09:00',
    endTime: template.end ?? '10:00',
    timeZone,
  };
}

function eventRow(
  store: DemoStore,
  account: ConnectedAccountTemplate,
  linkId: string,
  email: string,
  ownerId: string,
  template: ConnectedEventTemplate,
  now: Date
): CalendarEventRow {
  const id = eventId(linkId, template.key);
  const monday = mondayOf(todayIn(now, account.timeZone));
  const created = now.toISOString();
  const isTeams =
    account.calendarProvider === 'outlook' &&
    !!template.location?.de.includes('Teams');
  return {
    id,
    calendarId: calendarId(linkId, template.calendar),
    ownerId,
    title: template.title[store.locale],
    description: null,
    location: template.location?.[store.locale] ?? null,
    timing: timingOf(template, monday, account.timeZone),
    recurrence: template.weeklyCount
      ? [`RRULE:FREQ=WEEKLY;COUNT=${template.weeklyCount}`]
      : [],
    attendees: [],
    organizerEmail: email,
    organizerName: null,
    creatorEmail: email,
    conferenceUrl: isTeams
      ? demoMeetingUrl(id.replaceAll('-', '').slice(12))
      : null,
    conferenceProvider: isTeams ? 'microsoft_teams' : null,
    eventType: template.outOfOffice ? 'out_of_office' : 'default',
    status: 'confirmed',
    transparency: template.free ? 'transparent' : 'opaque',
    visibility: 'default',
    guestPolicy: {
      canInviteOthers: false,
      canModify: false,
      canSeeOtherGuests: true,
    },
    reminders: defaultReminders(),
    readOnly: false,
    icalUid: `${id}@${email.split('@')[1] ?? 'kalender.example'}`,
    sequence: 0,
    createdAt: created,
    updatedAt: created,
    exceptions: {},
  };
}

type Busy = { start: number; end: number; title: string };

function busyOccurrences(
  rows: readonly CalendarEventRow[],
  fromMs: number,
  toMs: number
): Busy[] {
  const busy: Busy[] = [];
  for (const row of rows) {
    if (row.transparency === 'transparent' || row.status === 'cancelled')
      continue;
    for (const occurrence of occurrencesOf(row, fromMs, toMs)) {
      if (occurrence.timing.allDay) continue;
      busy.push({
        start: timingStartMs(occurrence.timing),
        end: timingEndMs(occurrence.timing),
        title: occurrence.exception?.title ?? row.title,
      });
    }
  }
  return busy;
}

/**
 * The account's events that overlap the viewer's other busy events (other
 * calendars, bookings on them) in the next three weeks, as "A ↔ B" pairs.
 */
export function accountConflicts(
  store: DemoStore,
  email: string,
  now: Date
): string[] {
  const viewer = viewerOf(store);
  if (!viewer) return [];
  const own = new Set(accountCalendars(store, email).map((row) => row.id));
  const counting = new Set(
    calendarsTable(store)
      .list(
        (row) =>
          row.ownerId === viewer.userId &&
          !row.isSubscription &&
          row.contributesToAvailability &&
          !own.has(row.id)
      )
      .map((row) => row.id)
  );
  const fromMs = now.getTime();
  const toMs = fromMs + CONFLICT_DAYS * 86_400_000;
  const blocking = new Set(
    accountCalendars(store, email)
      .filter((row) => row.contributesToAvailability)
      .map((row) => row.id)
  );
  const mine = busyOccurrences(
    eventsTable(store).list((row) => blocking.has(row.calendarId)),
    fromMs,
    toMs
  );
  const others = busyOccurrences(
    eventsTable(store).list((row) => counting.has(row.calendarId)),
    fromMs,
    toMs
  );
  const pairs: string[] = [];
  for (const entry of mine) {
    for (const other of others) {
      if (entry.start < other.end && entry.end > other.start) {
        pairs.push(`${entry.title} ↔ ${other.title}`);
      }
    }
  }
  return [...new Set(pairs)];
}

/**
 * How many busy times the connected accounts' blocking calendars hold
 * between `fromMs` and `toMs`: the times booking links no longer offer.
 */
export function connectedBusyCount(
  store: DemoStore,
  fromMs: number,
  toMs: number
): number {
  const calendars = new Set<string>();
  for (const account of Object.values(connectedAccounts(store))) {
    for (const row of accountCalendars(store, account.email)) {
      if (row.contributesToAvailability) calendars.add(row.id);
    }
  }
  if (!calendars.size) return 0;
  return busyOccurrences(
    eventsTable(store).list((row) => calendars.has(row.calendarId)),
    fromMs,
    toMs
  ).length;
}

function logConflicts(
  store: DemoStore,
  state: Pick<ConnectedAccountState, 'linkId' | 'provider' | 'email'>,
  now: Date
): number {
  const conflicts = accountConflicts(store, state.email, now);
  if (conflicts.length) {
    log(
      store,
      {
        ...state,
        kind: 'conflicts',
        count: conflicts.length,
        details: conflicts,
      },
      now
    );
  }
  return conflicts.length;
}

export type ImportResult = {
  calendars: number;
  events: number;
  conflicts: number;
};

/**
 * The first sync of a newly connected account: its calendars and events
 * join the viewer's calendar, logged as connected, imported and conflicts.
 */
export function importAccount(
  store: DemoStore,
  account: { linkId: string; provider: DemoProvider; email: string },
  now: Date = new Date()
): ImportResult {
  const viewer = viewerOf(store);
  if (!viewer) return { calendars: 0, events: 0, conflicts: 0 };
  const template = accountTemplate(account.provider);
  const email = account.email.toLowerCase();
  const position =
    Math.max(
      -1,
      ...calendarsTable(store)
        .list((row) => row.ownerId === viewer.userId)
        .map((row) => row.position)
    ) + 1;
  template.calendars.forEach((calendar, index) => {
    calendarsTable(store).upsert({
      id: calendarId(account.linkId, calendar.key),
      ownerId: viewer.userId,
      name: calendar.primary ? email : calendar.name[store.locale],
      color: calendar.color,
      customColor: null,
      provider: template.calendarProvider,
      emailAddress: email,
      emailLinkKey: `connected:${account.linkId}`,
      // The viewer's own primary calendar sorts first, so bookings stay there.
      isPrimary: calendar.primary ?? false,
      isSubscription: false,
      isWritable: true,
      contributesToAvailability: calendar.busy,
      position: position + index,
    });
  });
  for (const event of template.events) {
    eventsTable(store).upsert(
      eventRow(
        store,
        template,
        account.linkId,
        email,
        viewer.userId,
        event,
        now
      )
    );
  }
  const state: ConnectedAccountState = {
    linkId: account.linkId,
    provider: account.provider,
    email,
    connectedAt: now.toISOString(),
    lastSyncAt: now.toISOString(),
    deltasApplied: 0,
  };
  setAccount(store, state);
  const base = { linkId: state.linkId, provider: state.provider, email };
  log(
    store,
    {
      ...base,
      kind: 'connected',
      count: template.calendars.length,
      details: template.calendars.map(
        (calendar) => calendar.name[store.locale]
      ),
    },
    now
  );
  log(
    store,
    {
      ...base,
      kind: 'imported',
      count: template.events.length,
      details: template.events.map((event) => event.title[store.locale]),
    },
    now
  );
  const conflicts = logConflicts(store, base, now);
  nudgeCalendar(store);
  return {
    calendars: template.calendars.length,
    events: template.events.length,
    conflicts,
  };
}

/**
 * A later sync: applies the account's next scripted change set (a moved,
 * a new or a cancelled event), or logs that nothing changed.
 */
export function syncAccount(
  store: DemoStore,
  linkId: string,
  now: Date = new Date()
): { updated: number; conflicts: number } {
  const state = connectedAccounts(store)[linkId];
  const viewer = viewerOf(store);
  if (!state || !viewer) return { updated: 0, conflicts: 0 };
  const template = accountTemplate(state.provider);
  const steps = template.deltas[state.deltasApplied];
  const base = { linkId, provider: state.provider, email: state.email };
  if (!steps) {
    log(store, { ...base, kind: 'unchanged', count: 0, details: [] }, now);
    setAccount(store, { ...state, lastSyncAt: now.toISOString() });
    return { updated: 0, conflicts: 0 };
  }
  const details: string[] = [];
  for (const step of steps) {
    if (step.kind === 'add') {
      eventsTable(store).upsert(
        eventRow(
          store,
          template,
          linkId,
          state.email,
          viewer.userId,
          step.event,
          now
        )
      );
      details.push(`+ ${step.event.title[store.locale]}`);
      continue;
    }
    const id = eventId(linkId, step.key);
    const row = eventsTable(store).get(id);
    if (!row) continue;
    if (step.kind === 'cancel') {
      eventsTable(store).remove(id);
      details.push(`− ${row.title}`);
      continue;
    }
    eventsTable(store).update(id, {
      timing: { ...row.timing, startTime: step.start, endTime: step.end },
      sequence: row.sequence + 1,
      updatedAt: now.toISOString(),
    });
    details.push(`↻ ${row.title} (${step.start}–${step.end})`);
  }
  setAccount(store, {
    ...state,
    deltasApplied: state.deltasApplied + 1,
    lastSyncAt: now.toISOString(),
  });
  log(store, { ...base, kind: 'updated', count: details.length, details }, now);
  const conflicts = logConflicts(store, base, now);
  nudgeCalendar(store);
  return { updated: details.length, conflicts };
}

/**
 * Removes the calendars and events an account brought, as the provider sync
 * stops: after Disconnect (calendar turned off) or the inbox's removal.
 */
export function disconnectAccount(
  store: DemoStore,
  linkId: string,
  now: Date = new Date()
): number {
  const state = connectedAccounts(store)[linkId];
  if (!state) return 0;
  const calendars = new Set(
    accountCalendars(store, state.email).map((row) => row.id)
  );
  let removed = 0;
  for (const row of eventsTable(store).list((event) =>
    calendars.has(event.calendarId)
  )) {
    eventsTable(store).remove(row.id);
    removed++;
  }
  for (const id of calendars) calendarsTable(store).remove(id);
  const { [linkId]: _gone, ...rest } = connectedAccounts(store);
  store.kv.set(CONNECTED_ACCOUNTS_KV, rest);
  log(
    store,
    {
      linkId,
      provider: state.provider,
      email: state.email,
      kind: 'disconnected',
      count: removed,
      details: [],
    },
    now
  );
  nudgeCalendar(store);
  return removed;
}
