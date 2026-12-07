/**
 * The team's collective link „Gespräch mit Lena und Jonas“ against the demo
 * backend: its time rules (starts 10:30–21:00 Vienna, none from 24 December
 * to 6 January, 24 hours' notice, the hosts' busy times) and what a booking
 * sets off (the confirmation in the inbox, the CRM contact, the follow-up).
 */

import { SYSTEM_PROPERTY_IDS } from '@property/constants';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { handleDemoRequest } from '../../../runtime/router';
import { loadDemoSeeds, seedWorld } from '../../../seed';
import { DEMO_PEOPLE, type DemoCompanyRow } from '../../../seed/world';
import { setDemoStore } from '../../../store/current';
import { ids } from '../../../store/ids';
import { DemoStore } from '../../../store/store';
import { loadDemoDomains } from '../..';
import { emailTables } from '../../email/model';
import {
  valueOf as propertyValue,
  referenceIds,
} from '../../tasks-projects-databases/properties';
import { tasksTable } from '../../tasks-projects-databases/tasks';
import { localToUtcMs, utcToLocal } from '../shared/time';
import { type BookingRow, bookingsTable } from './model';

// Monday, 7 December 2026, 09:00 in Vienna.
const NOW = new Date('2026-12-07T08:00:00Z');
const PROFILE = ids.uuid('scheduling-profile:team');
const EVENT = ids.uuid('scheduling-event:talk');
const VIENNA = 'Europe/Vienna';

let store: DemoStore;

const request = async (path: string, body?: unknown) => {
  const response = await handleDemoRequest(
    new Request(`https://demo.invalid${path}`, {
      method: body ? 'POST' : 'GET',
      body: body ? JSON.stringify(body) : undefined,
      headers: body ? { 'content-type': 'application/json' } : undefined,
    })
  );
  return { status: response.status, body: await response.json() };
};

type PublicSlot = { startsAt: string; endsAt: string };

const slots = async (date: string, timeZone = VIENNA) => {
  const { body } = await request(
    `/calendar/scheduling/public/${PROFILE}/${EVENT}/slots?date=${date}&timeZone=${encodeURIComponent(timeZone)}`
  );
  return body.slots as PublicSlot[];
};

const localTimes = (list: PublicSlot[], zone = VIENNA) =>
  list.map((slot) => utcToLocal(Date.parse(slot.startsAt), zone).time);

const book = (
  startsAt: string,
  guest: { name: string; email: string; requestId: string }
) =>
  request(`/calendar/scheduling/public/${PROFILE}/${EVENT}/book`, {
    name: guest.name,
    email: guest.email,
    startsAt,
    timeZone: VIENNA,
    requestId: guest.requestId,
    answers: { 'company-topic': 'Rollout Einsatzplanung' },
  });

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW });
  await Promise.all([loadDemoSeeds(), loadDemoDomains()]);
  store = new DemoStore('de');
  const world = seedWorld('de', NOW);
  await store.load({
    locale: 'de',
    version: world.version,
    seed: () => world,
    hooks: [],
  });
  setDemoStore(store);
}, 120_000);

afterAll(() => {
  vi.useRealTimers();
});

describe('the collective link', () => {
  it('is public, collective and hosted by Lena and Jonas', async () => {
    const { status, body } = await request(
      `/calendar/scheduling/public/${PROFILE}`
    );
    expect(status).toBe(200);
    const talk = body.profile.eventTypes.find(
      (eventType: { id: string }) => eventType.id === EVENT
    );
    expect(talk).toMatchObject({
      title: 'Gespräch mit Lena und Jonas',
      mode: 'collective',
      durationMinutes: 60,
      macroCall: true,
      requiresConfirmation: false,
      questions: [
        { id: 'company-topic', label: 'Firma / Thema', required: true },
      ],
    });
  });

  it('starts between 10:30 and 21:00 Vienna time, every 30 minutes', async () => {
    const list = await slots('2026-12-10');
    expect(list.length).toBeGreaterThan(0);
    for (const time of localTimes(list)) {
      expect(time >= '10:30' && time <= '21:00').toBe(true);
      expect(['00', '30']).toContain(time.slice(3));
    }
    for (const slot of list)
      expect(Date.parse(slot.endsAt) - Date.parse(slot.startsAt)).toBe(
        3_600_000
      );
  });

  it('keeps the same instants when the guest picks another zone', async () => {
    const vienna = await slots('2026-12-10');
    const utc = await slots('2026-12-10', 'UTC');
    // A Vienna day is 23:00–23:00 UTC, so a 10:30–21:00 day lies inside one UTC day.
    expect(utc.map((slot) => slot.startsAt)).toEqual(
      vienna.map((slot) => slot.startsAt)
    );
    expect(localTimes(utc, 'UTC')[0]! >= '09:30').toBe(true);
  });

  it('opens on public holidays but not from 24 December to 6 January', async () => {
    // 8 December is a public holiday in Austria; this link ignores holidays.
    expect((await slots('2026-12-08')).length).toBeGreaterThan(0);
    expect((await slots('2026-12-23')).length).toBeGreaterThan(0);
    for (const date of [
      '2026-12-24',
      '2026-12-25',
      '2026-12-31',
      '2027-01-01',
      '2027-01-06',
    ])
      expect(await slots(date)).toEqual([]);
    // Lena is on leave until 18 January; then the link is open again.
    expect((await slots('2027-01-20')).length).toBeGreaterThan(0);
  });

  it('keeps 24 hours of notice', async () => {
    for (const slot of [
      ...(await slots('2026-12-07')),
      ...(await slots('2026-12-08')),
    ])
      expect(Date.parse(slot.startsAt)).toBeGreaterThanOrEqual(
        NOW.getTime() + 24 * 3_600_000
      );
  });

  it('leaves out the days a co-host is on leave', async () => {
    // Jonas is on leave from Monday, 14 December, for three days.
    expect(await slots('2026-12-14')).toEqual([]);
    expect(await slots('2026-12-16')).toEqual([]);
  });

  it('leaves out times when a co-host is busy, with the buffers', async () => {
    const before = localTimes(await slots('2026-12-11'));
    const jonas = DEMO_PEOPLE.find((person) => person.key === 'jonas')!;
    // Jonas takes a round-robin demo 18:00–18:45 that day.
    const busy: BookingRow = {
      ...bookingsTable(store).list()[0]!,
      id: 'jonas-busy',
      eventTypeId: ids.uuid('scheduling-event:team-demo'),
      day: 20261211,
      start: '18:00',
      end: '18:45',
      timeZone: VIENNA,
      hosts: [jonas.userId],
      status: 'confirmed',
      calendarEventId: null,
    };
    bookingsTable(store).insert(busy);
    const after = localTimes(await slots('2026-12-11'));
    // 60 minutes plus 15 before and after: starts 17:00–18:30 collide.
    for (const time of ['17:00', '17:30', '18:00', '18:30'])
      expect(after).not.toContain(time);
    expect(before.filter((time) => !after.includes(time))).toEqual(
      before.filter((time) =>
        ['17:00', '17:30', '18:00', '18:30'].includes(time)
      )
    );
    bookingsTable(store).remove('jonas-busy');
  });

  it('lets team availability and the team calendar see bookings', async () => {
    const jonas = DEMO_PEOPLE.find((person) => person.key === 'jonas')!;
    const range = {
      start: new Date(localToUtcMs(20261211, '00:00', VIENNA)).toISOString(),
      end: new Date(localToUtcMs(20261212, '00:00', VIENNA)).toISOString(),
    };
    bookingsTable(store).insert({
      ...bookingsTable(store).list()[0]!,
      id: 'jonas-busy-2',
      day: 20261211,
      start: '18:00',
      end: '18:45',
      timeZone: VIENNA,
      hosts: [jonas.userId],
      status: 'confirmed',
      calendarEventId: null,
    });
    const availability = await request(
      '/dss/calendar-events/team/availability',
      {
        ...range,
        userIds: [jonas.userId],
      }
    );
    expect(availability.status).toBe(200);
    expect(availability.body.members[0].busy).toContainEqual({
      start: new Date(localToUtcMs(20261211, '18:00', VIENNA)).toISOString(),
      end: new Date(localToUtcMs(20261211, '18:45', VIENNA)).toISOString(),
    });
    const team = await request(
      `/dss/calendar-events/team?start=${range.start}&end=${range.end}`
    );
    expect(team.status).toBe(200);
    expect(
      team.body.members.map((member: { userId: string }) => member.userId)
    ).toContain(jonas.userId);
    const item = team.body.items.find(
      (entry: { ownerId: string; time: { startsAt: string } }) =>
        entry.ownerId === jonas.userId &&
        entry.time.startsAt ===
          new Date(localToUtcMs(20261211, '18:00', VIENNA)).toISOString()
    );
    // Busy only: no title, guests or links.
    expect(item).toMatchObject({ kind: 'busy' });
    expect(item).not.toHaveProperty('details');
    bookingsTable(store).remove('jonas-busy-2');
  });
});

describe('a booking', () => {
  it('confirms in the inbox, links the CRM contact and adds a follow-up', async () => {
    const [first] = await slots('2026-12-10');
    const { status, body } = await book(first!.startsAt, {
      name: 'Markus Ebner',
      email: 'markus.ebner@donautal-logistik.example',
      requestId: 'ebner',
    });
    expect(status).toBe(200);
    expect(body.booking.status).toBe('confirmed');
    const id = ids.uuid('booking-request:ebner');
    const row = bookingsTable(store).get(id)!;
    expect(row.hosts).toHaveLength(2);
    expect(row.calendarEventId).toBeTruthy();

    // The confirmation is a new inbox thread from the booking service.
    const tables = emailTables(store);
    const thread = tables.threads.get(ids.uuid(`email-thread:booking:${id}`));
    expect(thread?.inboxVisible).toBe(true);
    const [message] = tables.messages.list(
      (entry) => entry.threadId === thread!.id
    );
    expect(message!.subject).toMatch(
      /^Bestätigt: Gespräch mit Lena und Jonas mit Markus Ebner – /
    );
    expect(message!.labelIds).toContain('INBOX');
    expect(message!.to).toEqual([
      expect.objectContaining({
        email: 'markus.ebner@donautal-logistik.example',
      }),
    ]);
    expect(message!.bodyHtml).toContain('Rollout Einsatzplanung');

    // The follow-up task references the existing contact and its company.
    const task = tasksTable(store).get(
      ids.uuid(`task:booking-follow-up:${id}`)
    );
    expect(task?.name).toBe(
      'Nachfassen: Gespräch mit Lena und Jonas mit Markus Ebner'
    );
    expect(
      referenceIds(propertyValue(store, task!.id, SYSTEM_PROPERTY_IDS.CONTACTS))
    ).toEqual([ids.uuid('crm-contact:donautal:ebner')]);
    expect(
      referenceIds(
        propertyValue(store, task!.id, SYSTEM_PROPERTY_IDS.COMPANIES)
      )
    ).toEqual([ids.uuid('company:donautal')]);
    expect(
      referenceIds(
        propertyValue(store, task!.id, SYSTEM_PROPERTY_IDS.ASSIGNEES)
      )
    ).toEqual([DEMO_PEOPLE[0]!.userId]);
  });

  it('is taken for the next guest: both hosts are busy now', async () => {
    const [first] = await slots('2026-12-10');
    const taken = ids.uuid('booking-request:ebner');
    const row = bookingsTable(store).get(taken)!;
    const startsAt = new Date(
      localToUtcMs(row.day, row.start, row.timeZone)
    ).toISOString();
    expect(first!.startsAt).not.toBe(startsAt);
    const again = await book(startsAt, {
      name: 'Claudia Reiter',
      email: 'claudia.reiter@donautal-logistik.example',
      requestId: 'reiter',
    });
    expect(again.status).toBe(409);
  });

  it('offers its own time again when the guest moves it', async () => {
    const id = ids.uuid('booking-request:ebner');
    const row = bookingsTable(store).get(id)!;
    const response = await handleDemoRequest(
      new Request(
        `https://demo.invalid/calendar/scheduling/public/bookings/${id}/slots?date=2026-12-10&timeZone=${VIENNA}`,
        { headers: { authorization: `Bearer ${row.token}` } }
      )
    );
    const { slots: own } = (await response.json()) as { slots: PublicSlot[] };
    expect(localTimes(own)).toContain(row.start);
  });

  it('adds a new guest from a known company to its CRM contacts', async () => {
    const list = await slots('2026-12-18');
    const { status } = await book(list[0]!.startsAt, {
      name: 'Anna Neuhold',
      email: 'anna.neuhold@donautal-logistik.example',
      requestId: 'neuhold',
    });
    expect(status).toBe(200);
    const company = store
      .table<DemoCompanyRow>('companies')
      .get(ids.uuid('company:donautal'))!;
    const contact = company.contacts.find(
      (entry) => entry.email === 'anna.neuhold@donautal-logistik.example'
    );
    expect(contact?.name).toBe('Anna Neuhold');
    const task = tasksTable(store).get(
      ids.uuid(`task:booking-follow-up:${ids.uuid('booking-request:neuhold')}`)
    );
    expect(
      referenceIds(propertyValue(store, task!.id, SYSTEM_PROPERTY_IDS.CONTACTS))
    ).toEqual([ids.uuid(`crm-contact:donautal:${contact!.key}`)]);
  });

  it('still books a guest the CRM does not know, with a follow-up', async () => {
    const list = await slots('2026-12-19');
    const { status } = await book(list[0]!.startsAt, {
      name: 'Felix Unbekannt',
      email: 'felix@unbekannt.example',
      requestId: 'unknown',
    });
    expect(status).toBe(200);
    const task = tasksTable(store).get(
      ids.uuid(`task:booking-follow-up:${ids.uuid('booking-request:unknown')}`)
    );
    expect(task).toBeDefined();
    expect(
      propertyValue(store, task!.id, SYSTEM_PROPERTY_IDS.CONTACTS)
    ).toBeNull();
  });
});
