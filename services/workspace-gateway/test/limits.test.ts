import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { call, type Gateway, startGateway } from './harness';

let gateway: Gateway;
beforeEach(() => {
  gateway = startGateway();
});
afterEach(() => gateway.stop());

describe('request body limits', () => {
  test('413 above 256 KB on ordinary routes', async () => {
    const response = await call(gateway, 'PUT', '/workspace/arbeitsplatz', {
      body: { abteilung: 'x'.repeat(300 * 1024) },
    });
    expect(response.status).toBe(413);
    expect(await response.json()).toEqual({ error: 'Anfrage zu groß' });
  });

  test('delivery notes accept a photo up to 4 MB, not more', async () => {
    const photo = `data:image/png;base64,${'A'.repeat(1024 * 1024)}`;
    const allowed = await call(gateway, 'POST', '/workspace/lieferscheine', {
      session: 'einkauf',
      body: { tun: 'foto', bild: photo },
    });
    expect(allowed.status).toBe(422);

    const tooBig = await call(gateway, 'POST', '/workspace/lieferscheine', {
      session: 'einkauf',
      body: { tun: 'foto', bild: `${photo}${'A'.repeat(4 * 1024 * 1024)}` },
    });
    expect(tooBig.status).toBe(413);
    expect(await tooBig.json()).toEqual({ error: 'Anfrage zu groß' });
  });
});

describe('outbound timeout', () => {
  test('a Macro that never answers ends in 502', async () => {
    const response = await call(gateway, 'GET', '/workspace/me', {
      session: 'slow',
    });
    expect(response.status).toBe(502);
  });
});
