import { PROPERTY_OPTION_IDS } from '@property/constants';
import { expect, it } from 'vitest';
import { seedWorld } from '../../../seed';
import '../../../seed/auth';
import { DEMO_PEOPLE, DEMO_VIEWER } from '../../../seed/world';
import { memoryPersistence } from '../../../store/persistence';
import { DemoStore } from '../../../store/store';
import type { DemoLocale } from '../../../store/types';
import { TABLES } from '../../ai-agents-routines-search/shared/tables';
import { memberId, teamMembers } from '../../auth/model';
import {
  CALENDAR_TABLES,
  timedSlot,
} from '../../calendar-contacts-crm/calendar/model';
import { CRM_TABLES, CRM_TEAM_ID } from '../../calendar-contacts-crm/crm/model';
import {
  COMMS_KV,
  COMMS_TABLES,
} from '../../channels-calls-notifications/model';
import { EMAIL_TABLES, emailTables } from '../../email/model';
import { DRIVE_TABLES, NO_SHARING } from '../../storage-drive-projects/model';
import { SYS, TPD } from '../../tasks-projects-databases/model';
import { V } from '../../tasks-projects-databases/properties';
import { dashboardArtifact } from '../generate/artifacts/dashboard';
import { MODULE_BLOCKS } from '../generate/artifacts/dashboard-catalog';
import { moduleMetrics, moduleRecords } from './module-metrics';

const viewer = DEMO_VIEWER.userId;
const other = DEMO_PEOPLE[1]!.userId;
const now = () => new Date('2026-03-27T23:30:00Z');
const ids = MODULE_BLOCKS.map((b) => b.id);

// Rows are intentionally minimal. Names and user content must not leak into
// the typed chart payload. Only the membership and account fixtures are seeded.
async function world(locale: DemoLocale = 'de') {
  const store = new DemoStore(locale);
  const seed = seedWorld(locale, now());
  await store.load({
    locale,
    seed: () => seed,
    version: seed.version,
    hooks: [],
    persistence: memoryPersistence(),
  });
  const put = (table: string, id: string, row: Record<string, unknown>) => {
    store.table(table).upsert({ id, ...row });
  };
  return { store, locale, now, put };
}

function nativeRows(ctx: Awaited<ReturnType<typeof world>>, id: string) {
  const result = moduleRecords(ctx, viewer, id);
  if (!result) throw new Error(`Missing native records for ${id}`);
  const { metric, rows } = result;
  const metrics = moduleMetrics(ctx, viewer, [id]);
  expect(metric).toEqual(metrics[id]);
  expect(Object.keys(metric).sort()).toEqual([
    'labels',
    'note',
    'value',
    'values',
  ]);
  expect(rows).toHaveLength(metric.values.reduce((n, count) => n + count, 0));
  expect(metric.values).toEqual(
    metric.labels.map((_, i) => rows.filter((row) => row.bucket === i).length)
  );
  const html = dashboardArtifact(ctx.locale, 'Dashboard', [id], metrics);
  expect(html).toContain(`data-block="${id}"`);
  for (const payload of [JSON.stringify(result.metric), html]) {
    expect(payload).not.toMatch(
      /PRIVATE:|NEVER EXPORT|occurrenceKey|BODY ONLY/
    );
  }
  expect(JSON.stringify(rows)).not.toContain('BODY ONLY');
  return rows;
}

it('allows native records only for supported modules and an authenticated, known viewer', async () => {
  const ctx = await world();
  const supported = ['tasks', 'mail', 'companies', 'calendar'];
  for (const id of [...ids, '__proto__', 'unknown', 'cashflow']) {
    if (supported.includes(id)) {
      expect(moduleRecords(ctx, viewer, id)?.rows).toEqual([]);
      expect(moduleRecords(ctx, other, id)).toBeUndefined();
    } else {
      expect(moduleRecords(ctx, viewer, id)).toBeUndefined();
    }
  }
  ctx.store.setSession({ signedIn: false, userId: null });
  for (const id of supported)
    expect(moduleRecords(ctx, viewer, id)).toBeUndefined();
  ctx.store.setSession({ signedIn: true, userId: 'absent' });
  ctx.put(TPD.tasks, 'orphan', { ownerId: 'absent' });
  expect(moduleRecords(ctx, 'absent', 'tasks')).toBeUndefined();
});

it('reads selected metrics only and enforces the active viewer', async () => {
  const ctx = await world();
  expect(
    moduleMetrics(ctx, viewer, ['__proto__', 'unknown', 'cashflow'])
  ).toEqual({});
  expect(Object.keys(moduleMetrics(ctx, viewer, ['tasks', 'tasks']))).toEqual([
    'tasks',
  ]);
  expect(ctx.store.world.tables[EMAIL_TABLES.messages]).toBeUndefined();
  expect(moduleMetrics(ctx, other, ids)).toEqual({});
  ctx.store.setSession({ signedIn: false, userId: null });
  expect(moduleMetrics(ctx, viewer, ids)).toEqual({});
});

it('provides localised empty categories for every supported module, separate from denied access', async () => {
  const ctx = await world('en');
  ctx.store.kv.set(COMMS_KV.whatsappAccount, { status: 'connected' });
  const metrics = moduleMetrics(ctx, viewer, ids);
  expect(Object.keys(metrics)).toEqual(ids);
  for (const [id, metric] of Object.entries(metrics)) {
    expect(metric.value, id).toBe('0');
    expect(metric.labels.length, id).toBeGreaterThan(0);
    expect(metric.values).toEqual(metric.labels.map(() => 0));
  }
  expect(metrics.mail.labels).toEqual(['Unread', 'Read']);
  expect(metrics.calendar.labels[0]).toBe('28/03');
});

it('groups inbox threads, not individual messages, and freezes old counts after read changes', async () => {
  const ctx = await world();
  const linkId = emailTables(ctx.store).links.list(
    (l) => l.macro_id === viewer
  )[0]!.id;
  ctx.put(EMAIL_TABLES.threads, 'PRIVATE:thread', {
    linkId,
    ownerId: viewer,
    inboxVisible: true,
  });
  ctx.put(EMAIL_TABLES.threads, 'junk', {
    linkId,
    ownerId: viewer,
    inboxVisible: true,
  });
  ctx.put(EMAIL_TABLES.threads, 'other', {
    linkId: 'private',
    ownerId: other,
    inboxVisible: true,
  });
  ctx.put(EMAIL_TABLES.shares, 'share', { userId: viewer, threadId: 'other' });
  for (const id of ['own', 'reply', 'junk', 'other']) {
    ctx.put(EMAIL_TABLES.messages, id, {
      linkId,
      threadId: id === 'reply' || id === 'own' ? 'PRIVATE:thread' : id,
      internalDateTs: now().toISOString(),
      subject: id === 'reply' ? 'NEVER EXPORT' : 'Original',
      bodyText: 'BODY ONLY',
      snippet: 'BODY ONLY',
      inJunk: id === 'junk',
      isRead: id === 'reply',
      attachments: [],
      calendarInvitations: [],
    });
  }
  const first = moduleMetrics(ctx, viewer, ['mail']);
  expect(first.mail.values).toEqual([1, 0]);
  expect(nativeRows(ctx, 'mail')).toEqual([
    { id: 'PRIVATE:thread', title: 'NEVER EXPORT', bucket: 0 },
  ]);
  emailTables(ctx.store).messages.update('own', { isRead: true });
  emailTables(ctx.store).messages.update('reply', { subject: null });
  expect(nativeRows(ctx, 'mail')).toEqual([
    { id: 'PRIVATE:thread', title: 'Ohne Betreff', bucket: 1 },
  ]);
  expect(moduleMetrics(ctx, viewer, ['mail']).mail.values).toEqual([0, 1]);
  expect(first.mail.values).toEqual([1, 0]);
  expect(JSON.stringify(first)).not.toContain('NEVER EXPORT');
});

it('uses task properties, assignment, workspace and deletion boundaries', async () => {
  const ctx = await world();
  ctx.put(TPD.tasks, 'PRIVATE:mine', {
    ownerId: viewer,
    teamId: CRM_TEAM_ID,
    name: 'NEVER EXPORT',
    markdown: 'BODY ONLY',
  });
  ctx.put(TPD.tasks, 'deleted', { ownerId: viewer, deletedAt: 'yesterday' });
  ctx.put(TPD.tasks, 'another-team', { ownerId: viewer, teamId: 'foreign' });
  ctx.put(TPD.tasks, 'their-task', { ownerId: other });
  ctx.put(TPD.tasks, 'assigned', { ownerId: other, teamId: CRM_TEAM_ID });
  ctx.put(TPD.props, 'assigned', {
    values: {
      [SYS.ASSIGNEES]: { value: V.refs('USER', viewer) },
      [SYS.STATUS]: { value: V.select(PROPERTY_OPTION_IDS.STATUS.COMPLETED) },
    },
  });
  expect(moduleMetrics(ctx, viewer, ['tasks']).tasks.values).toEqual([
    1, 0, 0, 1, 0,
  ]);
  expect(nativeRows(ctx, 'tasks')).toEqual([
    { id: 'PRIVATE:mine', title: 'NEVER EXPORT', bucket: 0 },
    { id: 'assigned', title: 'Ohne Titel', bucket: 3 },
  ]);
});

it('handles Vienna DST, recurrences, cancelled dates and inaccessible calendars', async () => {
  const ctx = await world();
  ctx.put(CALENDAR_TABLES.calendars, 'personal', { ownerId: viewer });
  ctx.put(CALENDAR_TABLES.calendars, 'foreign', { ownerId: other });
  const event = {
    calendarId: 'personal',
    title: 'NEVER EXPORT',
    description: 'BODY ONLY',
    timing: timedSlot(20260328, '09:00', 30, 'Europe/Vienna'),
    status: 'confirmed',
    recurrence: ['RRULE:FREQ=DAILY;COUNT=8'],
    exceptions: { '20260329': { cancelled: true } },
  };
  ctx.put(CALENDAR_TABLES.events, 'PRIVATE:series', event);
  ctx.put(CALENDAR_TABLES.events, 'theirs', {
    ...event,
    calendarId: 'foreign',
  });
  ctx.put(CALENDAR_TABLES.events, 'cancelled', {
    ...event,
    status: 'cancelled',
  });
  const result = moduleMetrics(ctx, viewer, ['calendar']).calendar;
  expect(result.labels).toEqual([
    '28.03.',
    '29.03.',
    '30.03.',
    '31.03.',
    '01.04.',
    '02.04.',
    '03.04.',
  ]);
  expect(result.values).toEqual([1, 0, 1, 1, 1, 1, 1]);
  const rows = nativeRows(ctx, 'calendar');
  expect(rows.map((row) => row.bucket)).toEqual([0, 2, 3, 4, 5, 6]);
  expect(new Set(rows.map((row) => row.occurrenceKey)).size).toBe(6);
  expect(rows.every((row) => row.id === 'PRIVATE:series')).toBe(true);
  expect(rows.every((row) => row.subtitle === '09:00')).toBe(true);
});

it('opens a moved occurrence by original key and actual time alongside an all-day event', async () => {
  const ctx = await world('en');
  ctx.put(CALENDAR_TABLES.calendars, 'personal', { ownerId: viewer });
  const base = {
    calendarId: 'personal',
    status: 'confirmed',
    title: 'NEVER EXPORT',
    timing: timedSlot(20260327, '09:00', 30, 'Europe/Vienna'),
  };
  ctx.put(CALENDAR_TABLES.events, 'PRIVATE:moved', {
    ...base,
    recurrence: ['RRULE:FREQ=DAILY;COUNT=2'],
    exceptions: {
      '20260327': {
        timing: timedSlot(20260330, '13:00', 30, 'Europe/Vienna'),
        title: 'PRIVATE:rescheduled',
      },
      '20260328': { cancelled: true },
    },
  });
  ctx.put(CALENDAR_TABLES.events, 'PRIVATE:day', {
    ...base,
    recurrence: [],
    exceptions: {},
    timing: {
      ...base.timing,
      allDay: true,
      startDay: 20260330,
      endDay: 20260331,
    },
  });
  expect(nativeRows(ctx, 'calendar')).toMatchObject([
    {
      id: 'PRIVATE:day',
      bucket: 2,
      subtitle: 'All day',
      occurrenceKey: '2026-03-30',
    },
    {
      id: 'PRIVATE:moved',
      bucket: 2,
      title: 'PRIVATE:rescheduled',
      subtitle: '13:00',
      occurrenceKey: '2026-03-27T08:00:00.000Z',
      time: { kind: 'timed', startsAt: '2026-03-30T11:00:00.000Z' },
    },
  ]);
});

it('checks CRM permissions before counting visible companies in this team', async () => {
  const ctx = await world();
  const company = {
    teamId: CRM_TEAM_ID,
    country: 'AT',
    name: 'NEVER EXPORT',
    description: 'BODY ONLY',
  };
  ctx.put(CRM_TABLES.companies, 'PRIVATE:one', company);
  ctx.put(CRM_TABLES.companies, 'hidden', { ...company, hidden: true });
  ctx.put(CRM_TABLES.companies, 'merged', {
    ...company,
    mergedInto: 'PRIVATE:one',
  });
  ctx.put(CRM_TABLES.companies, 'other', { ...company, teamId: 'different' });
  expect(moduleMetrics(ctx, viewer, ['companies']).companies.values).toEqual([
    1, 0, 0, 0,
  ]);
  expect(nativeRows(ctx, 'companies')).toEqual([
    { id: 'PRIVATE:one', title: 'NEVER EXPORT', bucket: 0 },
  ]);
  teamMembers(ctx.store).update(memberId(CRM_TEAM_ID, viewer), {
    crm_access: false,
  });
  expect(moduleMetrics(ctx, viewer, ['companies']).companies).toMatchObject({
    value: '–',
    values: [],
  });
  expect(moduleRecords(ctx, viewer, 'companies')).toBeUndefined();
});

it('only counts visible Drive files, accessible databases and personal forms', async () => {
  const ctx = await world();
  const file = {
    ownerId: viewer,
    name: 'NEVER EXPORT',
    fileType: 'canvas',
    share: NO_SHARING,
  };
  ctx.put(DRIVE_TABLES.documents, 'canvas', file);
  ctx.put(DRIVE_TABLES.documents, 'sheet', {
    ...file,
    fileType: 'spreadsheet',
  });
  ctx.put(DRIVE_TABLES.documents, 'private', { ...file, ownerId: other });
  ctx.put(DRIVE_TABLES.documents, 'attachment', {
    ...file,
    isEmailAttachment: true,
  });
  ctx.put(DRIVE_TABLES.documents, 'trashed', {
    ...file,
    deletedAt: 'yesterday',
  });
  ctx.put(TPD.databases, 'shared', { ownerId: other, teamAccess: 'view' });
  ctx.put(TPD.databases, 'deleted', {
    ownerId: viewer,
    trashedAt: 'yesterday',
  });
  ctx.put(TPD.forms, 'mine', { ownerId: viewer, status: 'open' });
  ctx.put(TPD.forms, 'poll', { ownerId: viewer, status: 'open', poll: true });
  ctx.put(TPD.forms, 'other', { ownerId: other, status: 'open' });
  const data = moduleMetrics(ctx, viewer, ids);
  expect(data.documents.value).toBe('2');
  expect(data['drive-canvases'].values).toEqual([1, 0]);
  expect(data['drive-spreadsheets'].values).toEqual([1, 0, 0]);
  expect(data['drive-databases'].values).toEqual([0, 1]);
  expect(data['drive-forms'].values).toEqual([1, 0]);
  expect(JSON.stringify(data)).not.toContain('NEVER EXPORT');
});

it('respects participation, listing, ownership and the single linked messenger account', async () => {
  const ctx = await world();
  const { channels, notifications, calls, externalChats } = COMMS_TABLES;
  const member = { userId: viewer };
  ctx.put(channels, 'team', { channelType: 'team', participants: [member] });
  ctx.put(channels, 'left', {
    channelType: 'private',
    participants: [{ ...member, leftAt: 'yesterday' }],
  });
  ctx.put(calls, 'attended', { participants: [member], invitees: [viewer] });
  ctx.put(calls, 'missed', { participants: [], invitees: [viewer] });
  ctx.put(calls, 'foreign', { participants: [], invitees: [other] });
  ctx.put(notifications, 'mine', { userId: viewer, state: 'UNSEEN' });
  ctx.put(notifications, 'cleared', {
    userId: viewer,
    state: 'SEEN',
    clearedBy: 'clear-id',
  });
  ctx.put(notifications, 'other', { userId: other, state: 'UNSEEN' });
  const chat = {
    ownerId: viewer,
    visibility: 'LISTED',
    source: 'USER',
    name: 'NEVER EXPORT',
  };
  ctx.put(TABLES.sessions, 'listed', chat);
  ctx.put(TABLES.sessions, 'hidden', { ...chat, visibility: 'HIDDEN' });
  ctx.put(TABLES.sessions, 'archived', { ...chat, archivedAt: 'yesterday' });
  ctx.put(TABLES.sessions, 'theirs', { ...chat, ownerId: other });
  ctx.put('sched_bookings', 'mine', { hosts: [viewer], status: 'confirmed' });
  ctx.put('sched_bookings', 'other', { hosts: [other], status: 'confirmed' });
  ctx.put(TPD.prs, 'draft', { status: 'open', draft: true });
  ctx.put(TPD.prs, 'merged', { status: 'merged' });
  ctx.put(externalChats, 'private', { unreadCount: 7 });
  expect(moduleMetrics(ctx, viewer, ['external']).external.value).toBe('–');
  ctx.store.kv.set(COMMS_KV.whatsappAccount, { status: 'connected' });
  const data = moduleMetrics(ctx, viewer, ids);
  expect(data.external.values).toEqual([1, 0]);
  expect(data.channels.values).toEqual([0, 0, 1, 0]);
  expect(data.calls.values).toEqual([0, 1, 1]);
  expect(data.notifications.values).toEqual([1, 0]);
  expect(data.agents.values).toEqual([1, 0, 0]);
  expect(data.reviews.values).toEqual([1, 0, 1, 0]);
  expect(data['booking-links'].values).toEqual([1, 0, 0, 0, 0]);
  expect(JSON.stringify(data)).not.toMatch(/NEVER EXPORT|macro\||@/);
  ctx.store.setSession({ signedIn: true, userId: other });
  expect(moduleMetrics(ctx, other, ['external']).external.value).toBe('–');
});

it('uses the native contract status calculation without modifying the sender’s packets', async () => {
  const ctx = await world();
  const packet = {
    title: 'NEVER EXPORT',
    sentAt: '2026-03-20T08:00:00Z',
    expiresAt: '2026-03-27T23:29:00Z',
    recipients: [{ role: 'signer', email: 'private@example.invalid' }],
  };
  ctx.put('contracts_packets', 'expired', { ownerId: viewer, packet });
  ctx.put('contracts_packets', 'other', { ownerId: other, packet });
  ctx.put('contracts_packets', 'void', {
    ownerId: viewer,
    packet: { ...packet, voidedAt: packet.sentAt },
  });
  ctx.put('contracts_packets', 'done', {
    ownerId: viewer,
    packet: {
      ...packet,
      recipients: [{ role: 'signer', signedAt: packet.sentAt }],
    },
  });
  ctx.put('contracts_packets', 'draft', {
    ownerId: viewer,
    packet: { recipients: [] },
  });
  const before = JSON.stringify(ctx.store.world.tables.contracts_packets);
  const metrics = moduleMetrics(ctx, viewer, ['contracts']);
  expect(metrics.contracts.values).toEqual([1, 0, 0, 1, 0, 1, 1]);
  expect(JSON.stringify(metrics)).not.toMatch(/NEVER EXPORT|@/);
  expect(JSON.stringify(ctx.store.world.tables.contracts_packets)).toBe(before);
});

it('limits routine status to my active and paused routines', async () => {
  const ctx = await world();
  ctx.put(TABLES.routines, 'active', { owner: viewer, enabled: true });
  ctx.put(TABLES.routines, 'paused', { owner: viewer, enabled: false });
  ctx.put(TABLES.routines, 'other', { owner: other, enabled: true });
  ctx.put(TABLES.routines, 'deleted', {
    owner: viewer,
    enabled: true,
    deletedAt: 'yesterday',
  });
  expect(moduleMetrics(ctx, viewer, ['routines']).routines.values).toEqual([
    1, 1,
  ]);
});

it('respects project membership, team and public ACLs without double counting', async () => {
  const ctx = await world();
  const project = {
    ownerId: other,
    memberIds: [],
    share: { teamShareAccessLevel: 'VIEW' },
  };
  ctx.put(TPD.initiatives, 'owned', {
    ...project,
    ownerId: viewer,
    memberIds: [viewer],
  });
  ctx.put(TPD.initiatives, 'member', { ...project, memberIds: [viewer] });
  ctx.put(TPD.initiatives, 'team', project);
  ctx.put(TPD.initiatives, 'private', { ...project, share: {} });
  ctx.put(TPD.initiatives, 'foreign', {
    ...project,
    ownerId: 'another-workspace',
  });
  ctx.put(TPD.initiatives, 'public', {
    ...project,
    share: { linkShare: 'PUBLIC', linkShareAccessLevel: 'READ' },
  });
  ctx.put(TPD.initiatives, 'deleted', { ...project, deletedAt: 'yesterday' });
  const metrics = moduleMetrics(ctx, viewer, ['tasks-projects']);
  expect(metrics['tasks-projects'].values).toEqual([1, 1, 2]);
});

it('follows the native Agents artifact filter, including HTML and HTM but not dashboard revisions', async () => {
  const ctx = await world();
  const file = { ownerId: viewer, fileType: 'html', share: NO_SHARING };
  ctx.put(DRIVE_TABLES.documents, 'mine', file);
  ctx.put(DRIVE_TABLES.documents, 'shared', {
    ...file,
    fileType: 'HTM',
    ownerId: other,
    directAccess: [{ userId: viewer, accessLevel: 'view' }],
  });
  ctx.put(DRIVE_TABLES.documents, 'private', { ...file, ownerId: other });
  ctx.put(DRIVE_TABLES.documents, 'deleted', {
    ...file,
    deletedAt: 'yesterday',
  });
  ctx.put(DRIVE_TABLES.documents, 'attachment', {
    ...file,
    isEmailAttachment: true,
  });
  ctx.put(DRIVE_TABLES.documents, 'dashboard', {
    ...file,
    fileType: 'artifact',
  });
  expect(moduleMetrics(ctx, viewer, ['artifacts']).artifacts.values).toEqual([
    1, 1,
  ]);
});
