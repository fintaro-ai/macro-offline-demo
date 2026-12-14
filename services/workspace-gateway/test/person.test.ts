import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { DIRECTORY_ENTRY } from '../src/identity/directory';
import { RECHTE_KEY, standardRechte } from '../src/identity/rights';
import { call, type Gateway, startGateway } from './harness';

let gateway: Gateway;
beforeEach(() => {
  gateway = startGateway();
});
afterEach(() => gateway.stop());

async function me(session: 'it' | 'vertrieb' | 'einkauf' | 'hr') {
  const response = await call(gateway, 'GET', '/workspace/me', { session });
  expect(response.status).toBe(200);
  return response.json();
}

describe('person mapping', () => {
  test('a mapped Macro user becomes their directory person with rights', async () => {
    const body = await me('vertrieb');
    expect(body.persona).toMatchObject({
      id: 'vertrieb1',
      userId: 'macro|vertrieb@example.test',
      name: 'Mia Vertrieb',
      vorname: 'Mia',
      abteilung: 'Vertrieb',
      rolle: 'mitarbeiter',
      gruppen: ['vertrieb', 'projekt-x', 'alle'],
      rechtegruppen: ['mitarbeitende'],
    });
    expect(body.persona.rechte.sort()).toEqual([
      'screen:chat',
      'screen:dashboard',
      'screen:wissen',
    ]);
    expect(body.istIT).toBe(false);
  });

  test('the IT admin gets every screen and module', async () => {
    const body = await me('it');
    expect(body.istIT).toBe(true);
    expect(body.startPage).toBe('overview');
    expect(body.screens).toEqual([
      'communication',
      'dashboard',
      'brain',
      'sandbox',
      'cockpit',
      'workshop',
      'delivery-notes',
    ]);
  });

  test('a Macro user without a directory entry has no profile: 403', async () => {
    for (const path of ['/workspace/me', '/workspace/dashboard/page']) {
      const response = await call(gateway, 'GET', path, { session: 'neu' });
      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({
        error: 'Kein Arbeitsplatz-Profil',
      });
    }
  });

  test('the directory refuses a person id that is an email or Macro id', () => {
    for (const personId of ['someone@example.test', 'macro|someone']) {
      expect(
        DIRECTORY_ENTRY.safeParse({
          macroUserId: 'macro|someone@example.test',
          tenant: 'acme',
          personId,
          name: null,
          vorname: null,
          titel: 'x',
          abteilung: 'x',
          rolle: 'mitarbeiter',
          gruppen: [],
          rechtegruppen: [],
          farbe: '#000000',
        }).success
      ).toBe(false);
    }
  });

  test('a saved rights state overrides the directory defaults', async () => {
    const stand = standardRechte();
    stand.personen.vertrieb1 = {
      rechtegruppen: ['mitarbeitende', 'leitung'],
      bereiche: ['vertrieb', 'alle'],
    };
    stand.freigeber = { vertrieb: ['vertrieb1'], projekte: ['it'] };
    gateway.store('acme').write(RECHTE_KEY, stand);

    const body = await me('vertrieb');
    expect(body.persona.rechte).toContain('screen:lage');
    expect(body.persona.gruppen).toEqual([
      'vertrieb',
      'alle',
      'freigabe:vertrieb',
      'keine-freigabe:projekte',
    ]);
  });

  test('start page: welcome before a dashboard exists, dashboard after', async () => {
    expect((await me('vertrieb')).startPage).toBe('welcome');
    await call(gateway, 'GET', '/workspace/dashboard/page');
    expect((await me('vertrieb')).startPage).toBe('dashboard');
  });

  test('start page: other roles go to the dashboard', async () => {
    expect((await me('hr')).startPage).toBe('dashboard');
  });

  test('start page: without any screen, the dashboard', async () => {
    const body = await me('einkauf');
    expect(body.screens).toEqual(['delivery-notes']);
    expect(body.startPage).toBe('dashboard');
  });

  test('each tenant has its own store', async () => {
    gateway.store('acme').write('arbeitsplatz-vertrieb1', {
      arbeitsweise: 'chat',
    });
    gateway.store('other').write('arbeitsplatz-vertrieb1', {
      arbeitsweise: 'dashboard',
    });
    expect((await me('vertrieb')).einstellungen).toEqual({
      arbeitsweise: 'chat',
    });
  });
});
