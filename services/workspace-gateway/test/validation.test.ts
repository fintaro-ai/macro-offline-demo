import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { call, type Gateway, type Session, startGateway } from './harness';

let gateway: Gateway;
beforeEach(() => {
  gateway = startGateway();
});
afterEach(() => gateway.stop());

/** Writes of every group that read a body, with a caller allowed in. */
const WRITES: [string, string, Session][] = [
  ['PUT', '/workspace/arbeitsplatz', 'vertrieb'],
  ['POST', '/workspace/team/aufgabe', 'vertrieb'],
  ['PUT', '/workspace/dashboard', 'vertrieb'],
  ['POST', '/workspace/dashboard/bauen', 'vertrieb'],
  ['POST', '/workspace/lieferscheine', 'einkauf'],
  ['POST', '/workspace/it/bestellung', 'it'],
  ['POST', '/workspace/it/vorschlag', 'it'],
  ['POST', '/workspace/chat', 'vertrieb'],
  ['POST', '/workspace/brain/suche', 'vertrieb'],
  ['POST', '/workspace/insel', 'vertrieb'],
  ['PUT', '/workspace/it/rechte', 'it'],
  ['POST', '/workspace/it/freigaben', 'it'],
  ['POST', '/workspace/sandbox', 'it'],
];

describe('input validation', () => {
  for (const [method, path, session] of WRITES) {
    test(`${method} ${path}: 400 for malformed JSON`, async () => {
      const response = await call(gateway, method, path, {
        session,
        rawBody: '{"kaputt": ',
      });
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ error: 'Ungültiges JSON' });
    });

    test(`${method} ${path}: 400 for JSON that is not an object`, async () => {
      const response = await call(gateway, method, path, {
        session,
        rawBody: '[1, 2]',
      });
      expect(response.status).toBe(400);
    });
  }

  test('a missing body counts as an empty object', async () => {
    const response = await call(gateway, 'PUT', '/workspace/arbeitsplatz');
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, einstellungen: {} });
  });

  test('wrong field types answer 400', async () => {
    const response = await call(gateway, 'POST', '/workspace/dashboard/bauen', {
      body: { modus: 'neu', wuensche: 'b_termine' },
    });
    expect(response.status).toBe(400);
  });
});
