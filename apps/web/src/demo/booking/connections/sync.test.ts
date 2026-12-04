import { beforeAll, describe, expect, it, vi } from 'vitest';
import {
  type DemoPendingEmailLink,
  PENDING_EMAIL_LINKS_KV,
} from '../../handlers/auth/integrations';
import {
  calendarsTable,
  eventsTable,
} from '../../handlers/calendar-contacts-crm/calendar/model';
import { handleDemoRequest } from '../../runtime/router';
import { seedWorld } from '../../seed';
import '../../seed/auth';
import { setDemoStore } from '../../store/current';
import { loadHooks } from '../../store/hooks';
import { DemoStore } from '../../store/store';
import '../../handlers/auth';
import '../../handlers/email';
import '../../handlers/calendar-connections';
import { accountTemplate } from './accounts';
import {
  accountCalendars,
  connectedAccounts,
  connectedBusyCount,
  syncAccount,
  syncLog,
} from './sync';

const store = new DemoStore('de');
const DAY_MS = 86_400_000;

beforeAll(async () => {
  setDemoStore(store);
  await store.load({
    locale: 'de',
    version: 9012,
    seed: seedWorld,
    hooks: loadHooks(),
  });
});

const request = (method: string, path: string) =>
  handleDemoRequest(new Request(`https://demo.invalid${path}`, { method }));

/** The app's connect flow: start the link, pick the account, complete it. */
async function connect(provider: 'gmail' | 'outlook'): Promise<string> {
  const started = await request(
    'POST',
    `/auth/link/${provider}?scopes=${provider === 'gmail' ? 'gmail_and_calendar' : 'mail_and_calendar'}`
  );
  expect(started.status).toBe(200);
  const { authorization_url, link_id } = (await started.json()) as {
    authorization_url: string;
    link_id: string;
  };
  // The app goes to the simulated sign-in, never to a provider's page.
  expect(authorization_url).toContain('#/demo-sign-in?link_id=');
  const pending =
    store.kv.get<DemoPendingEmailLink[]>(PENDING_EMAIL_LINKS_KV) ?? [];
  const link = pending.find((entry) => entry.id === link_id);
  expect(link?.calendar).toBe(true);
  // What the sign-in page records when the visitor allows access.
  const address = accountTemplate(link?.provider ?? 'GMAIL').address;
  store.kv.set(
    PENDING_EMAIL_LINKS_KV,
    pending.map((entry) =>
      entry.id === link_id ? { ...entry, email: address } : entry
    )
  );
  const init = await request('POST', `/email/email/init?link_id=${link_id}`);
  expect(init.status).toBe(200);
  expect(await init.json()).toEqual({ link_id });
  await vi.waitFor(
    () => expect(connectedAccounts(store)[link_id]).toBeDefined(),
    {
      timeout: 15_000,
    }
  );
  return link_id;
}

describe('calendar connections', () => {
  let outlook = '';
  let google = '';

  it('imports both accounts’ calendars and events on the first sync', {
    timeout: 40_000,
  }, async () => {
    outlook = await connect('outlook');
    google = await connect('gmail');
    const microsoft = accountTemplate('OUTLOOK');
    const outlookCalendars = accountCalendars(store, microsoft.address);
    expect(outlookCalendars).toHaveLength(2);
    expect(outlookCalendars.every((row) => row.provider === 'outlook')).toBe(
      true
    );
    const googleCalendars = accountCalendars(
      store,
      accountTemplate('GMAIL').address
    );
    expect(
      googleCalendars.map((row) => row.contributesToAvailability).sort()
    ).toEqual([false, true]);
    const outlookEvents = eventsTable(store).list((row) =>
      outlookCalendars.some((calendar) => calendar.id === row.calendarId)
    );
    expect(outlookEvents).toHaveLength(microsoft.events.length);
    const kinds = syncLog(store).map((entry) => entry.kind);
    expect(kinds).toEqual(expect.arrayContaining(['connected', 'imported']));
    const imported = syncLog(store).find(
      (entry) => entry.kind === 'imported' && entry.linkId === outlook
    );
    expect(imported?.count).toBe(microsoft.events.length);
  });

  it('counts the blocking busy times guests no longer see', () => {
    const now = Date.now();
    expect(
      connectedBusyCount(store, now - 7 * DAY_MS, now + 21 * DAY_MS)
    ).toBeGreaterThan(5);
  });

  it('applies the provider’s later changes, then reports no changes', () => {
    expect(syncAccount(store, google).updated).toBe(2);
    expect(
      syncLog(store)[0]?.kind === 'updated' ||
        syncLog(store)[1]?.kind === 'updated'
    ).toBe(true);
    expect(syncAccount(store, google).updated).toBe(1);
    expect(syncAccount(store, google).updated).toBe(0);
    expect(syncLog(store)[0]?.kind).toBe('unchanged');
  });

  it('removes what an account brought when its calendar is turned off', async () => {
    const before = calendarsTable(store).count();
    const response = await request(
      'DELETE',
      `/email/email/links/${outlook}/calendar`
    );
    expect(response.ok).toBe(true);
    await vi.waitFor(() =>
      expect(connectedAccounts(store)[outlook]).toBeUndefined()
    );
    expect(calendarsTable(store).count()).toBe(before - 2);
    expect(
      accountCalendars(store, accountTemplate('OUTLOOK').address)
    ).toHaveLength(0);
    const last = syncLog(store)[0];
    expect(last?.kind).toBe('disconnected');
    expect(last?.count).toBe(accountTemplate('OUTLOOK').events.length);
  });

  it('refuses a second link to an address that is already connected', async () => {
    const started = await request(
      'POST',
      '/auth/link/gmail?scopes=gmail_and_calendar'
    );
    const { link_id } = (await started.json()) as { link_id: string };
    const pending =
      store.kv.get<DemoPendingEmailLink[]>(PENDING_EMAIL_LINKS_KV) ?? [];
    store.kv.set(
      PENDING_EMAIL_LINKS_KV,
      pending.map((entry) =>
        entry.id === link_id
          ? { ...entry, email: accountTemplate('GMAIL').address }
          : entry
      )
    );
    const init = await request('POST', `/email/email/init?link_id=${link_id}`);
    expect(init.status).toBe(400);
  });
});
