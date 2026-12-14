import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { RECHTE_KEY, standardRechte } from '../src/identity/rights';
import { call, type Gateway, startGateway } from './harness';

let gateway: Gateway;
beforeEach(() => {
  gateway = startGateway();
});
afterEach(() => gateway.stop());

async function me(session: 'it' | 'vertrieb' | 'einkauf' | 'hr' | 'neu') {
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

  test('an unmapped Macro user is an employee without department', async () => {
    const body = await me('neu');
    expect(body.persona).toMatchObject({
      id: 'macro|neu@example.test',
      name: 'Ben Neu',
      rolle: 'mitarbeiter',
      abteilung: '',
      gruppen: ['alle'],
      rechtegruppen: ['mitarbeitende'],
    });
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
