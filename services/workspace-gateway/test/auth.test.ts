import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { call, type Gateway, startGateway } from './harness';

let gateway: Gateway;
beforeEach(() => {
  gateway = startGateway();
});
afterEach(() => gateway.stop());

describe('session check', () => {
  test('health needs no session', async () => {
    const response = await gateway.app.request('/health');
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
  });

  test('401 without any session', async () => {
    const response = await call(gateway, 'GET', '/workspace/me', {
      session: null,
    });
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: 'Nicht angemeldet' });
  });

  test('401 when Macro rejects the session', async () => {
    const response = await call(gateway, 'GET', '/workspace/me', {
      session: 'invalid',
    });
    expect(response.status).toBe(401);
  });

  test('401 for an agent session', async () => {
    const response = await call(gateway, 'GET', '/workspace/me', {
      session: 'agent',
    });
    expect(response.status).toBe(401);
  });

  test('a session cookie is forwarded like a bearer token', async () => {
    const response = await call(gateway, 'GET', '/workspace/me', {
      session: 'vertrieb',
      cookie: true,
    });
    expect(response.status).toBe(200);
  });

  test('502 when Macro is unreachable', async () => {
    gateway.macro.stop();
    const response = await call(gateway, 'GET', '/workspace/me');
    expect(response.status).toBe(502);
  });

  test('every route checks the session, even unknown ones', async () => {
    const response = await call(gateway, 'GET', '/workspace/team', {
      session: null,
    });
    expect(response.status).toBe(401);
  });

  test('demo-only routes (group F) do not exist', async () => {
    for (const [method, path] of [
      ['GET', '/workspace/personas'],
      ['POST', '/workspace/switch'],
      ['POST', '/workspace/demo/befuellen'],
      ['POST', '/workspace/demo/reset'],
    ] as const) {
      const response = await call(gateway, method, path, { session: 'it' });
      expect(response.status).toBe(404);
    }
  });
});
