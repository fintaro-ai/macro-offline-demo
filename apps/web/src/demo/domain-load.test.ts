import { beforeAll, describe, expect, it } from 'vitest';
import { loadDemoDomains } from './handlers';
import { COMMS_TABLES } from './handlers/channels-calls-notifications/model';
import { clearDemoIssues, DEMO_UNHANDLED } from './runtime/diagnostics';
import { handleDemoRequest } from './runtime/router';
import { loadDemoSeeds, seedWorld } from './seed';
import { setDemoStore } from './store/current';
import { DemoStore } from './store/store';

/**
 * Requests the app sends on ordinary pages (Home, Chat, Settings, Scheduling,
 * Customers) that once fell through to a schema sample because the module
 * answering them was never imported by its domain's `index.ts`.
 */
const ANSWERED = [
  'GET /auth/user/hotkey-profiles',
  'GET /dss/external-chats',
  'GET /dss/slack/imports',
  'GET /calendar/scheduling/settings',
  'GET /calendar/scheduling/bookings',
  'GET /contacts/contacts',
  'GET /dss/crm/settings',
  'GET /dss/databases',
  'GET /dss/forms/accessible',
  'GET /cognition/import/state',
  'GET /auth/team_agents',
  'GET /auth/team/domain',
  'GET /auth/team/subteams',
  'GET /auth/team/computers',
  'GET /dss/user-api-keys',
  'GET /dss/account-managers',
  'GET /dss/passwords/teams/team-1/items',
  'GET /cognition/integrations/dialpad/connection',
  'GET /email/email/settings/operations',
  'GET /email/email/threads/thread-1/read-receipts',
  'GET /dss/reminders/email/thread-1',
  'GET /dss/github_pull_requests/facets',
  'GET /dss/crm/pipelines',
  'GET /dss/saved_views',
  'GET /dss/crm/email-privacy',
  'GET /dss/whatsapp/account',
];

describe('demo domains', () => {
  let failures: { module: string; error: string }[] = [];

  beforeAll(async () => {
    // As `install.ts` does: the store exists before the domains load.
    const store = new DemoStore('de');
    setDemoStore(store);
    const results = await Promise.all([loadDemoSeeds(), loadDemoDomains()]);
    failures = results.flat().map((failure) => ({
      module: failure.module,
      error: String(failure.error),
    }));
    const world = seedWorld('de', new Date('2026-11-29T12:30:00Z'));
    await store.load({
      locale: 'de',
      version: world.version,
      seed: () => world,
      hooks: [],
    });
  }, 180_000);

  it('load without a failure (a route or resolver registered twice fails here)', () => {
    expect(failures).toEqual([]);
  });

  it.each(['de', 'en'] as const)(
    'seed calls and external chats in %s',
    (locale) => {
      const world = seedWorld(locale, new Date('2026-11-29T12:30:00Z'));
      expect(
        Object.keys(world.tables[COMMS_TABLES.calls] ?? {}).length
      ).toBeGreaterThan(0);
      expect(
        Object.keys(world.tables[COMMS_TABLES.externalChats] ?? {}).length
      ).toBeGreaterThan(0);
    }
  );

  it.each(ANSWERED)('answer %s with their own handler', async (request) => {
    const [method, path] = request.split(' ') as [string, string];
    clearDemoIssues();
    const response = await handleDemoRequest(
      new Request(`https://demo.invalid${path}`, { method })
    );
    expect(DEMO_UNHANDLED.map((issue) => `${issue.kind} ${issue.key}`)).toEqual(
      []
    );
    expect(response.status).toBeLessThan(500);
  });
});
