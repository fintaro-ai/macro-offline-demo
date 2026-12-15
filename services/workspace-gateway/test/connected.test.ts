import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { call, type Gateway, type Session, startGateway } from './harness';

const SETUP_PLAN = {
  firma: {
    name: 'Beispiel AG',
    beschreibung: '',
    groesse: 50,
    budgetMonatEuro: 500,
  },
  teams: [{ name: 'Vertrieb', personen: 5, kontingentEuro: 100 }],
  ziele: ['Angebote schneller'],
  ceo: { name: 'CEO', auftrag: 'Führen', budgetEuro: 100 },
  agenten: [],
  konnektoren: ['mail'],
  freigabe: {
    neueAgentenBrauchenFreigabe: true,
    rabattGrenzeProzent: 10,
    freigeber: ['it'],
    hardwareKey: false,
  },
};

let gateway: Gateway;
beforeEach(() => {
  gateway = startGateway();
});
afterEach(() => gateway.stop());

/** Every group B–E route, with a caller allowed in and a valid body. */
const ROUTES: [string, string, Session, unknown, string][] = [
  // (B) brain
  ['POST', '/workspace/brain/suche', 'vertrieb', { frage: 'x' }, 'Brain'],
  ['GET', '/workspace/brain/vorschlaege', 'vertrieb', undefined, 'Brain'],
  [
    'POST',
    '/workspace/brain/vorschlaege',
    'vertrieb',
    { id: 'p1', aktion: 'ablehnen' },
    'Brain',
  ],
  ['GET', '/workspace/wissen', 'vertrieb', undefined, 'Brain'],
  ['GET', '/workspace/wissen/netz', 'vertrieb', undefined, 'Brain'],
  ['GET', '/workspace/freigaben/wissen', 'hr', undefined, 'Brain'],
  [
    'POST',
    '/workspace/chat',
    'vertrieb',
    { text: 'Wer ist zuständig?' },
    'Brain',
  ],
  [
    'POST',
    '/workspace/werkzeuge/brain_suche',
    'vertrieb',
    { frage: 'x' },
    'Brain',
  ],
  ['POST', '/workspace/werkzeuge/agenten_status', 'it', {}, 'Paperclip'],
  [
    'POST',
    '/workspace/werkzeuge/pipeline',
    'vertrieb',
    {},
    'Datenquelle für pipeline',
  ],
  // (C) SyncLogin
  ['GET', '/workspace/it/page/rights', 'it', undefined, 'SyncLogin'],
  ['GET', '/workspace/it/rechte', 'it', undefined, 'SyncLogin'],
  [
    'PUT',
    '/workspace/it/rechte',
    'it',
    { gruppen: [], personen: {} },
    'SyncLogin',
  ],
  // (D) Paperclip
  ['GET', '/workspace/team', 'vertrieb', undefined, 'Paperclip'],
  ['GET', '/workspace/insel', 'vertrieb', undefined, 'Paperclip'],
  [
    'POST',
    '/workspace/insel',
    'vertrieb',
    { aktion: 'delegieren', ziel: 'it', text: 'x' },
    'Paperclip',
  ],
  [
    'POST',
    '/workspace/team/delegieren',
    'vertrieb',
    { agentId: 'a', text: 'x' },
    'Paperclip',
  ],
  ['GET', '/workspace/chat/seite', 'vertrieb', undefined, 'Paperclip'],
  [
    'POST',
    '/workspace/chat/raum',
    'vertrieb',
    { id: 'c', text: 'x' },
    'Paperclip',
  ],
  ['GET', '/workspace/lage', 'it', undefined, 'Paperclip'],
  [
    'POST',
    '/workspace/manufaktur',
    'it',
    { tun: 'einreichen', id: 'e' },
    'Paperclip',
  ],
  ['GET', '/workspace/it/page/overview', 'it', undefined, 'Paperclip'],
  ['GET', '/workspace/it/page/ceo', 'it', undefined, 'Paperclip'],
  ['GET', '/workspace/it/page/team', 'it', undefined, 'Paperclip'],
  ['GET', '/workspace/it/page/approvals', 'it', undefined, 'Paperclip'],
  ['GET', '/workspace/it/page/setup', 'it', undefined, 'Paperclip'],
  ['GET', '/workspace/it/ceo', 'it', undefined, 'Paperclip'],
  ['POST', '/workspace/it/ceo', 'it', { text: 'Status?' }, 'Paperclip'],
  ['POST', '/workspace/it/agent', 'it', { id: 'a', pause: true }, 'Paperclip'],
  [
    'POST',
    '/workspace/it/freigaben',
    'it',
    { id: 'f', aktion: 'approve' },
    'Paperclip',
  ],
  ['POST', '/workspace/it/einrichten', 'it', SETUP_PLAN, 'Paperclip'],
  ['DELETE', '/workspace/it/einrichten', 'it', undefined, 'Paperclip'],
  // (E) sandbox control
  ['GET', '/workspace/sandbox', 'it', undefined, 'Sandbox-Steuerung'],
  [
    'POST',
    '/workspace/sandbox',
    'it',
    { id: 's', tun: 'pausieren' },
    'Sandbox-Steuerung',
  ],
];

describe('groups B–E without adapters', () => {
  for (const [method, path, session, body, system] of ROUTES) {
    test(`${method} ${path} answers 503 (${system})`, async () => {
      const response = await call(gateway, method, path, { session, body });
      expect(response.status).toBe(503);
      expect(await response.json()).toEqual({
        error: `${system} ist nicht angebunden`,
      });
    });

    test(`${method} ${path} answers 401 without session`, async () => {
      const response = await call(gateway, method, path, {
        session: null,
        body,
      });
      expect(response.status).toBe(401);
    });
  }

  test('a question is not stored when the brain cannot answer', async () => {
    await call(gateway, 'POST', '/workspace/chat', { body: { text: 'Hallo' } });
    const history = await call(gateway, 'GET', '/workspace/chat');
    expect(await history.json()).toEqual([]);
  });
});

describe('groups B–E access before the system is asked', () => {
  test('IT routes: 403 for everyone not it-admin', async () => {
    for (const [method, path, session, body] of ROUTES) {
      if (session !== 'it' || !path.startsWith('/workspace/it/')) continue;
      const response = await call(gateway, method, path, {
        session: 'vertrieb',
        body,
      });
      expect(response.status).toBe(403);
    }
  });

  test('brain: hr may approve knowledge without the screen, not see the net', async () => {
    const approvals = await call(
      gateway,
      'GET',
      '/workspace/freigaben/wissen',
      {
        session: 'hr',
      }
    );
    expect(approvals.status).toBe(503);
    const net = await call(gateway, 'GET', '/workspace/wissen/netz', {
      session: 'hr',
    });
    expect(net.status).toBe(403);
    expect(await net.json()).toEqual({ error: 'Kein Zugriff' });
  });

  test('brain: unknown tool 404, unknown decision 400', async () => {
    const tool = await call(gateway, 'POST', '/workspace/brain/zaubern', {
      body: {},
    });
    expect(tool.status).toBe(404);
    const decision = await call(
      gateway,
      'POST',
      '/workspace/brain/vorschlaege',
      {
        body: { id: 'p1', aktion: 'zaubern' },
      }
    );
    expect(decision.status).toBe(400);
  });

  test('chat: 400 for an empty question', async () => {
    const response = await call(gateway, 'POST', '/workspace/chat', {
      body: { text: '  ' },
    });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'Frage fehlt' });
  });

  test('tools: unknown 404, outside the data areas 403, no screen 403', async () => {
    const unknown = await call(
      gateway,
      'POST',
      '/workspace/werkzeuge/zaubern',
      {
        body: {},
      }
    );
    expect(unknown.status).toBe(404);
    const outside = await call(
      gateway,
      'POST',
      '/workspace/werkzeuge/stoerungen',
      {
        body: {},
      }
    );
    expect(outside.status).toBe(403);
    expect(await outside.json()).toEqual({ error: 'Kein Zugriff' });
    const noScreen = await call(
      gateway,
      'POST',
      '/workspace/werkzeuge/posteingang',
      {
        session: 'einkauf',
        body: {},
      }
    );
    expect(noScreen.status).toBe(403);
  });

  test('screens: chat, cockpit, workshop and sandbox are checked', async () => {
    const cases: [string, string, Session, unknown][] = [
      ['POST', '/workspace/team/delegieren', 'einkauf', {}],
      ['GET', '/workspace/chat/seite', 'einkauf', undefined],
      ['GET', '/workspace/lage', 'vertrieb', undefined],
      ['POST', '/workspace/manufaktur', 'vertrieb', {}],
      ['GET', '/workspace/sandbox', 'vertrieb', undefined],
      ['POST', '/workspace/sandbox', 'vertrieb', { id: 's', tun: 'pausieren' }],
    ];
    for (const [method, path, session, body] of cases) {
      const response = await call(gateway, method, path, { session, body });
      expect(response.status).toBe(403);
    }
  });

  test('sandbox: unknown action 400', async () => {
    const response = await call(gateway, 'POST', '/workspace/sandbox', {
      session: 'it',
      body: { id: 's', tun: 'zaubern' },
    });
    expect(response.status).toBe(400);
  });
});
