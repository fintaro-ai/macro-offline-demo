import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { ORDERS_KEY } from '../src/domain/delivery-notes';
import { call, type Gateway, startGateway } from './harness';

let gateway: Gateway;
beforeEach(() => {
  gateway = startGateway();
});
afterEach(() => gateway.stop());

describe('assistant conversation', () => {
  test('GET reads and DELETE clears the stored history', async () => {
    const message = { id: 'm1', von: 'ich', text: 'Hallo', zeit: 'z' };
    gateway.store().write('chat-vertrieb1', [message]);

    const read = await call(gateway, 'GET', '/workspace/chat');
    expect(await read.json()).toEqual([message]);

    const cleared = await call(gateway, 'DELETE', '/workspace/chat');
    expect(await cleared.json()).toEqual({ ok: true });
    const after = await call(gateway, 'GET', '/workspace/chat');
    expect(await after.json()).toEqual([]);
  });

  test('403 without the chat screen, 401 without session', async () => {
    for (const method of ['GET', 'DELETE']) {
      const forbidden = await call(gateway, method, '/workspace/chat', {
        session: 'einkauf',
      });
      expect(forbidden.status).toBe(403);
      const signedOut = await call(gateway, method, '/workspace/chat', {
        session: null,
      });
      expect(signedOut.status).toBe(401);
    }
  });
});

describe('workshop reads', () => {
  const entry = (id: string, autor: string, status: string) => ({
    id,
    art: 'agent',
    name: id,
    auftrag: 'Fasst jeden Morgen die Post zusammen.',
    ausloeser: 'taeglich',
    werkzeuge: [],
    budgetEuro: 20,
    team: 'IT',
    autor: { id: autor, name: autor, abteilung: 'IT' },
    status,
    verlauf: [],
    erstellt: '2026-12-01T00:00:00.000Z',
  });

  beforeEach(() => {
    gateway.store().write('manufaktur', {
      eintraege: [
        entry('own-draft', 'it', 'entwurf'),
        entry('other-draft', 'someone', 'entwurf'),
        entry('submitted', 'someone', 'zur-abnahme'),
        entry('accepted', 'someone', 'abgenommen'),
      ],
    });
  });

  test('GET lists own entries, submitted ones for acceptors, accepted ones', async () => {
    const response = await call(gateway, 'GET', '/workspace/manufaktur', {
      session: 'it',
    });
    const ids = (await response.json()).eintraege.map(
      (e: { id: string }) => e.id
    );
    expect(ids).toEqual(['own-draft', 'submitted', 'accepted']);
  });

  test('page: tools without brain tools, rights, no company without Paperclip', async () => {
    const response = await call(gateway, 'GET', '/workspace/manufaktur/seite', {
      session: 'it',
    });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toMatchObject({
      bauen: true,
      abnehmen: true,
      firma: false,
      ich: 'it',
      ausloeser: { taeglich: 'täglich um 7:00' },
    });
    const names = body.werkzeuge.map((t: { name: string }) => t.name);
    expect(names).toContain('agenten_status');
    expect(names).not.toContain('brain_suche');
  });

  test('403 without the workshop screen, 401 without session', async () => {
    for (const path of [
      '/workspace/manufaktur',
      '/workspace/manufaktur/seite',
    ]) {
      expect((await call(gateway, 'GET', path)).status).toBe(403);
      expect((await call(gateway, 'GET', path, { session: null })).status).toBe(
        401
      );
    }
  });
});

describe('delivery notes', () => {
  const ORDER = {
    nummer: 'B-1',
    lieferant: 'Lieferant GmbH',
    datum: '2026-12-01',
    positionen: [
      { artikel: 'A-1', bezeichnung: 'Schraube', menge: 10, einheit: 'Stk' },
      { artikel: 'A-2', bezeichnung: 'Mutter', menge: 5, einheit: 'Stk' },
    ],
  };
  const HEAD = {
    lieferant: 'Lieferant GmbH',
    nummer: 'LS-7',
    datum: '2026-12-10',
    bestellnummer: 'B-1',
    positionen: [
      { artikel: 'A-1', bezeichnung: 'Schraube', menge: '10', einheit: 'Stk' },
      { artikel: 'A-2', bezeichnung: 'Mutter', menge: 5, einheit: 'Stk' },
    ],
  };

  beforeEach(() => {
    gateway.store().write(ORDERS_KEY, [ORDER]);
  });

  test('GET answers notes, purchase orders and no examples', async () => {
    const response = await call(gateway, 'GET', '/workspace/lieferscheine', {
      session: 'einkauf',
    });
    expect(await response.json()).toEqual({
      liste: [],
      bestellungen: [ORDER],
      beispiele: [],
      kiLesen: false,
    });
  });

  test('enter by hand, correct, then book without deviations', async () => {
    const created = await call(gateway, 'POST', '/workspace/lieferscheine', {
      session: 'einkauf',
      body: { tun: 'hand', daten: HEAD },
    });
    expect(created.status).toBe(200);
    const state = await created.json();
    const note = state.liste[0];
    expect(state.neu).toBe(note.id);
    expect(note).toMatchObject({
      status: 'erfasst',
      gelesenVon: 'hand',
      erfasst: { wer: 'Leo Einkauf', wann: '2026-12-14T09:00:00.000Z' },
    });
    expect(note.positionen[0].menge).toBe(10);
    expect(note.abgleich.abweichungen).toBe(0);

    const corrected = await call(gateway, 'POST', '/workspace/lieferscheine', {
      session: 'einkauf',
      body: {
        tun: 'speichern',
        id: note.id,
        daten: { ...HEAD, nummer: 'LS-8' },
      },
    });
    expect((await corrected.json()).liste[0].nummer).toBe('LS-8');

    const booked = await call(gateway, 'POST', '/workspace/lieferscheine', {
      session: 'einkauf',
      body: { tun: 'buchen', id: note.id },
    });
    expect((await booked.json()).liste[0]).toMatchObject({
      status: 'gebucht',
      gebucht: { wer: 'Leo Einkauf', teilweise: false },
    });

    const again = await call(gateway, 'POST', '/workspace/lieferscheine', {
      session: 'einkauf',
      body: { tun: 'buchen', id: note.id },
    });
    expect(again.status).toBe(400);
  });

  test('booking with a deviation asks the supplier back', async () => {
    const short = {
      ...HEAD,
      positionen: [{ artikel: 'A-1', bezeichnung: 'Schraube', menge: 4 }],
    };
    const created = await call(gateway, 'POST', '/workspace/lieferscheine', {
      session: 'einkauf',
      body: { tun: 'hand', daten: short },
    });
    const id = (await created.json()).neu;
    const booked = await call(gateway, 'POST', '/workspace/lieferscheine', {
      session: 'einkauf',
      body: { tun: 'buchen', id },
    });
    const note = (await booked.json()).liste[0];
    expect(note.status).toBe('rueckfrage');
    expect(note.gebucht.teilweise).toBe(true);
    expect(note.rueckfrage.text).toContain('LS-7');
  });

  test('refusals: example, photo checks, empty head, unknown action', async () => {
    const cases: [unknown, number][] = [
      [{ tun: 'beispiel', id: 'x' }, 400],
      [{ tun: 'foto', bild: 'data:text/plain;base64,AAAA' }, 400],
      [
        { tun: 'foto', bild: `data:image/png;base64,${'A'.repeat(3_500_000)}` },
        413,
      ],
      [{ tun: 'foto', bild: 'data:image/png;base64,AAAA' }, 422],
      [{ tun: 'hand', daten: {} }, 400],
      [{ tun: 'buchen', id: 'unknown' }, 400],
      [{ tun: 'zaubern' }, 400],
    ];
    for (const [body, status] of cases) {
      const response = await call(gateway, 'POST', '/workspace/lieferscheine', {
        session: 'einkauf',
        body,
      });
      expect(response.status).toBe(status);
    }
  });

  test('photo refusal tells the page to offer entry by hand', async () => {
    const response = await call(gateway, 'POST', '/workspace/lieferscheine', {
      session: 'einkauf',
      body: { tun: 'foto', bild: 'data:image/jpeg;base64,AAAA' },
    });
    expect((await response.json()).vonHand).toBe(true);
  });

  test('403 without the module, 401 without session', async () => {
    for (const method of ['GET', 'POST']) {
      const forbidden = await call(
        gateway,
        method,
        '/workspace/lieferscheine',
        {
          session: 'vertrieb',
          body: {},
        }
      );
      expect(forbidden.status).toBe(403);
      const signedOut = await call(
        gateway,
        method,
        '/workspace/lieferscheine',
        {
          session: null,
        }
      );
      expect(signedOut.status).toBe(401);
    }
  });
});
