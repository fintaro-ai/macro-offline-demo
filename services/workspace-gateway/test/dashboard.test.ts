import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { call, type Gateway, startGateway } from './harness';

let gateway: Gateway;
beforeEach(() => {
  gateway = startGateway();
});
afterEach(() => gateway.stop());

const PROGRAMM = [
  'root = Dashboard("Mein Tag", [b_termine])',
  'b_termine = Liste("Heute", te.rows, "titel", "ort", null, "zeit", "l")',
  'te = Query("termine_heute", {}, {rows: []})',
].join('\n');

describe('dashboard', () => {
  test('GET builds the default dashboard on first read', async () => {
    const response = await call(gateway, 'GET', '/workspace/dashboard');
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.programm).toStartWith('root = Dashboard("Guten Morgen, Mia"');
    expect(body.versionen).toEqual([]);
    expect(body.ki).toBe(false);
    expect(
      body.chips.find((c: { id: string }) => c.id === 'b_pipeline')
    ).toEqual({
      id: 'b_pipeline',
      label: 'Gewichtete Pipeline',
      vorgeschlagen: true,
    });
  });

  test('PUT saves a version, DELETE undoes it, ?alles=1 clears all', async () => {
    const first = await call(gateway, 'GET', '/workspace/dashboard');
    const standard = (await first.json()).programm;

    const saved = await call(gateway, 'PUT', '/workspace/dashboard', {
      body: { programm: PROGRAMM, anlass: 'Gebaut' },
    });
    expect(saved.status).toBe(200);
    const stand = await saved.json();
    expect(stand.programm).toBe(PROGRAMM);
    expect(stand.versionen).toEqual([
      {
        programm: standard,
        zeit: '2026-12-14T09:00:00.000Z',
        anlass: 'Gebaut',
      },
    ]);

    const undone = await call(gateway, 'DELETE', '/workspace/dashboard');
    expect(await undone.json()).toEqual({ programm: standard, versionen: [] });

    const cleared = await call(
      gateway,
      'DELETE',
      '/workspace/dashboard?alles=1'
    );
    expect(await cleared.json()).toEqual({ programm: null, versionen: [] });

    const page = await call(gateway, 'GET', '/workspace/dashboard/page');
    expect((await page.json()).programm).toBeNull();
  });

  test('PUT refuses an invalid program with its errors', async () => {
    const response = await call(gateway, 'PUT', '/workspace/dashboard', {
      body: { programm: 'kein programm' },
    });
    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error).toBe('Dashboard ungültig');
    expect(Array.isArray(body.fehler)).toBe(true);
  });

  test('PUT refuses a missing or too long program', async () => {
    for (const programm of [undefined, 'x'.repeat(50_001)]) {
      const response = await call(gateway, 'PUT', '/workspace/dashboard', {
        body: { programm },
      });
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ error: 'Dashboard zu groß' });
    }
  });

  test('bauen: a new program from wishes, only with allowed tools', async () => {
    const response = await call(gateway, 'POST', '/workspace/dashboard/bauen', {
      body: {
        modus: 'neu',
        wuensche: ['b_termine', 'b_stoerungen'],
        freitext: '',
      },
    });
    const body = await response.json();
    expect(body.art).toBe('voll');
    expect(body.quelle).toBe('demo');
    expect(body.programm).toContain('b_termine = ');
    // `stoerungen` belongs to technik/it, not to this person.
    expect(body.programm).not.toContain('b_stoerungen');
  });

  test('bauen: a change from one sentence', async () => {
    const response = await call(gateway, 'POST', '/workspace/dashboard/bauen', {
      body: { modus: 'aendern', programm: PROGRAMM, wunsch: 'Aufgaben dazu' },
    });
    const body = await response.json();
    expect(body.antwort).toBe('„Meine Aufgaben“ hinzugefügt.');
    expect(body.programm).toContain('b_aufgaben = ');
  });

  test('page lists tools by data area, project tools via the project', async () => {
    const response = await call(gateway, 'GET', '/workspace/dashboard/page');
    const body = await response.json();
    expect(body.werkzeuge).toContain('pipeline');
    expect(body.werkzeuge).toContain('projekt_status');
    expect(body.werkzeuge).not.toContain('stoerungen');
    expect(body.versionen).toBe(0);
    expect(body.labels.b_termine).toBe('Meine Termine heute');
    expect(body.vorschlaege.length).toBeLessThanOrEqual(4);
  });

  test('welcome derives the template from the department', async () => {
    const response = await call(gateway, 'GET', '/workspace/dashboard/welcome');
    const body = await response.json();
    expect(body).toMatchObject({
      vorname: 'Mia',
      titel: 'Vertrieb Innendienst',
      abteilungStart: 'vertrieb',
      weiseStart: null,
      chat: true,
      ki: false,
    });
    expect(body.abteilungen).toHaveLength(6);
  });

  test('403 without the dashboard screen on every dashboard route', async () => {
    for (const [method, path] of [
      ['GET', '/workspace/dashboard'],
      ['PUT', '/workspace/dashboard'],
      ['DELETE', '/workspace/dashboard'],
      ['POST', '/workspace/dashboard/bauen'],
      ['GET', '/workspace/dashboard/page'],
      ['GET', '/workspace/dashboard/welcome'],
    ] as const) {
      const response = await call(gateway, method, path, {
        session: 'einkauf',
        body: {},
      });
      expect(response.status).toBe(403);
    }
  });

  test('401 without session', async () => {
    const response = await call(gateway, 'GET', '/workspace/dashboard/page', {
      session: null,
    });
    expect(response.status).toBe(401);
  });
});
