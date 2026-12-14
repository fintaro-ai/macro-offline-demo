import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { call, type Gateway, startGateway } from './harness';

let gateway: Gateway;
beforeEach(() => {
  gateway = startGateway();
});
afterEach(() => gateway.stop());

describe('IT level, group A', () => {
  test('kalkulation prices size, data and agent budget', async () => {
    const response = await call(
      gateway,
      'GET',
      '/workspace/it/kalkulation?groesse=100&datenGb=1500&budget=500',
      { session: 'it' }
    );
    expect(await response.json()).toEqual({
      paket: 'Server L',
      nutzer: 'bis 100 Nutzer',
      datenGb: 1500,
      einmalig: [
        { posten: 'Server L: Hardware, Einrichtung & Onboarding', euro: 20000 },
        { posten: 'Zusätzlicher Speicher (+1000 GB)', euro: 1000 },
      ],
      monatlich: [
        { posten: 'Wartung & Support inkl. Cloud-Abo', euro: 320 },
        { posten: 'Agenten-Budget (Obergrenze inkl. 20 % Reserve)', euro: 600 },
      ],
      summeEinmalig: 21000,
      summeMonatlich: 920,
    });
  });

  test('kalkulation falls back on unknown values', async () => {
    const response = await call(
      gateway,
      'GET',
      '/workspace/it/kalkulation?groesse=7&datenGb=3&budget=-5',
      { session: 'it' }
    );
    const body = await response.json();
    expect(body.paket).toBe('Server M');
    expect(body.datenGb).toBe(500);
    expect(body.summeMonatlich).toBe(320);
  });

  test('order: place, re-place while ordered, move on, then keep', async () => {
    gateway.stop();
    gateway = startGateway({ localTools: true });
    const empty = await call(gateway, 'GET', '/workspace/it/bestellung', {
      session: 'it',
    });
    expect(await empty.json()).toEqual({ bestellung: null, richtwerte: true });

    const placed = await call(gateway, 'POST', '/workspace/it/bestellung', {
      session: 'it',
      body: {
        firma: 'Beispiel AG',
        groesse: 50,
        datenGb: 500,
        agentenBudget: 100,
      },
    });
    const order = (await placed.json()).bestellung;
    expect(order.nummer).toMatch(/^WS-2026-\d{4}$/);
    expect(order).toMatchObject({
      firma: 'Beispiel AG',
      bestelltVon: 'Ida Admin',
      status: 'bestellt',
    });

    const replaced = await call(gateway, 'POST', '/workspace/it/bestellung', {
      session: 'it',
      body: { firma: 'Neu AG', groesse: 100, datenGb: 500, agentenBudget: 0 },
    });
    const second = (await replaced.json()).bestellung;
    expect(second.nummer).toBe(order.nummer);
    expect(second.firma).toBe('Neu AG');
    expect(second.kalkulation.paket).toBe('Server L');

    const moved = await call(gateway, 'POST', '/workspace/it/bestellung', {
      session: 'it',
      body: { weiter: true },
    });
    const third = (await moved.json()).bestellung;
    expect(third.status).toBe('vorbereitet');
    expect(third.verlauf.map((s: { schritt: string }) => s.schritt)).toEqual([
      'bestellt',
      'vorbereitet',
    ]);

    const kept = await call(gateway, 'POST', '/workspace/it/bestellung', {
      session: 'it',
      body: { firma: 'Später AG', groesse: 50, datenGb: 500, agentenBudget: 0 },
    });
    expect((await kept.json()).bestellung.firma).toBe('Neu AG');
  });

  test('order: moving on by hand is refused outside local runs', async () => {
    await call(gateway, 'POST', '/workspace/it/bestellung', {
      session: 'it',
      body: {
        firma: 'Beispiel AG',
        groesse: 50,
        datenGb: 500,
        agentenBudget: 0,
      },
    });
    const response = await call(gateway, 'POST', '/workspace/it/bestellung', {
      session: 'it',
      body: { weiter: true },
    });
    expect(response.status).toBe(400);
    const page = await call(gateway, 'GET', '/workspace/it/bestellung', {
      session: 'it',
    });
    expect((await page.json()).bestellung.status).toBe('bestellt');
  });

  test('order number uses the UTC year', async () => {
    const timeZone = process.env.TZ;
    process.env.TZ = 'Pacific/Kiritimati';
    gateway.stop();
    gateway = startGateway({ now: () => new Date('2026-12-31T23:30:00.000Z') });
    try {
      const response = await call(gateway, 'POST', '/workspace/it/bestellung', {
        session: 'it',
        body: { firma: 'X', groesse: 50, datenGb: 500, agentenBudget: 0 },
      });
      expect((await response.json()).bestellung.nummer).toStartWith('WS-2026-');
    } finally {
      process.env.TZ = timeZone;
    }
  });

  test('order refuses an incomplete body', async () => {
    const response = await call(gateway, 'POST', '/workspace/it/bestellung', {
      session: 'it',
      body: { firma: 'X' },
    });
    expect(response.status).toBe(400);
  });

  test('vorschlag picks templates from the description', async () => {
    const response = await call(gateway, 'POST', '/workspace/it/vorschlag', {
      session: 'it',
      body: {
        name: 'Beispiel AG',
        beschreibung: 'Wir planen Projekte und prüfen Rechnungen',
        groesse: 50,
      },
    });
    const body = await response.json();
    expect(body.agenten).toEqual([
      'buchhaltung',
      'projekt',
      'vertrieb',
      'service',
      'wissen',
    ]);
    expect(body.ziele).toHaveLength(3);
    expect(body.quelle).toBe('regel');
    expect(body.ceoAuftrag).toContain('Beispiel AG');
  });

  test('403 for everyone not it-admin, 401 without session', async () => {
    for (const [method, path] of [
      ['GET', '/workspace/it/kalkulation'],
      ['GET', '/workspace/it/bestellung'],
      ['POST', '/workspace/it/bestellung'],
      ['POST', '/workspace/it/vorschlag'],
    ] as const) {
      const forbidden = await call(gateway, method, path, {
        session: 'vertrieb',
        body: {},
      });
      expect(forbidden.status).toBe(403);
      const signedOut = await call(gateway, method, path, { session: null });
      expect(signedOut.status).toBe(401);
    }
  });
});
