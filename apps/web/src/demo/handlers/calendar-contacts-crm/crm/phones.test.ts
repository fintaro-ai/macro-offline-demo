/**
 * A CRM contact's phone numbers: stored ones, numbers from imported Dialpad
 * calls with the contact, and the list the visitor saves.
 *
 *   bunx vitest run --project demo src/demo/handlers/calendar-contacts-crm/crm/phones.test.ts
 */
import { beforeAll, expect, it } from 'vitest';
import { handleDemoRequest } from '../../../runtime/router';
import { seedWorld } from '../../../seed';
import '../../../seed/auth';
import '../../../seed/calendar-contacts-crm';
import '../../../seed/channels-calls-notifications';
import { setDemoStore } from '../../../store/current';
import { DemoStore } from '../../../store/store';
import '../../channels-calls-notifications';
import './index';
import { contactsTable } from './model';
import { contactPhones } from './phones';
import { records } from './records';

const store = new DemoStore('de');

beforeAll(async () => {
  setDemoStore(store);
  await store.load({ locale: 'de', version: 9014, seed: seedWorld, hooks: [] });
});

const request = (method: string, path: string, body?: unknown) =>
  handleDemoRequest(
    new Request(`https://demo.invalid/dss/crm/${path}`, {
      method,
      ...(body === undefined
        ? {}
        : {
            body: JSON.stringify(body),
            headers: { 'content-type': 'application/json' },
          }),
    })
  );

function contactId(name: string): string {
  const data = records(store, store.session.userId);
  const contact = [...(data?.contacts.values() ?? [])].find(
    (entry) => entry.name === name
  );
  expect(contact).toBeDefined();
  return contact?.id ?? '';
}

type Phones = { phones: { phone: string; source: string }[] };

it('adds the number a contact called from to the stored ones', async () => {
  const response = await request(
    'GET',
    `contacts/${contactId('Monika Steinbauer')}/phones`
  );
  expect(response.status).toBe(200);
  const { phones } = (await response.json()) as Phones;
  expect(phones).toEqual([
    { phone: '+437325557711', source: 'manual' },
    { phone: '+436645557712', source: 'call' },
  ]);
});

it('keeps a number called without a name once, on the contact with it', () => {
  const pfeiffer = contactsTable(store)
    .list()
    .find((contact) => contact.name === 'Thomas Pfeiffer');
  expect(pfeiffer).toBeDefined();
  const phones = contactPhones(store, pfeiffer?.id ?? '', {});
  expect(phones.map((entry) => entry.phone)).toEqual(['+49895554710']);
});

it('saves the list, keeping where kept numbers came from', async () => {
  const id = contactId('Monika Steinbauer');
  const saved = await request('PUT', `contacts/${id}/phones`, {
    phones: ['+43 664 555 7712', '+43 732 555 7799'],
  });
  expect(saved.status).toBe(200);
  const expected = [
    { phone: '+436645557712', source: 'call' },
    { phone: '+437325557799', source: 'manual' },
  ];
  expect(((await saved.json()) as Phones).phones).toEqual(expected);
  const read = await request('GET', `contacts/${id}/phones`);
  expect(((await read.json()) as Phones).phones).toEqual(expected);
  expect((await request('PUT', `contacts/${id}/phones`, {})).status).toBe(400);
});
