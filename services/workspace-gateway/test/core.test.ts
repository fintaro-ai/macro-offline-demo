import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { call, type Gateway, startGateway } from './harness';

let gateway: Gateway;
beforeEach(() => {
  gateway = startGateway();
});
afterEach(() => gateway.stop());

describe('PUT /workspace/arbeitsplatz', () => {
  test('saves template and way of working and moves the start page', async () => {
    const response = await call(gateway, 'PUT', '/workspace/arbeitsplatz', {
      body: { abteilung: 'marketing', arbeitsweise: 'chat' },
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: true,
      einstellungen: { abteilung: 'marketing', arbeitsweise: 'chat' },
    });

    const me = await call(gateway, 'GET', '/workspace/me');
    expect((await me.json()).startPage).toBe('communication');
  });

  test('ignores invalid values and keeps earlier ones', async () => {
    await call(gateway, 'PUT', '/workspace/arbeitsplatz', {
      body: { abteilung: 'gf' },
    });
    const response = await call(gateway, 'PUT', '/workspace/arbeitsplatz', {
      body: { abteilung: 'nirgends', arbeitsweise: 42 },
    });
    expect(await response.json()).toEqual({
      ok: true,
      einstellungen: { abteilung: 'gf' },
    });
  });

  test('401 without session', async () => {
    const response = await call(gateway, 'PUT', '/workspace/arbeitsplatz', {
      session: null,
      body: {},
    });
    expect(response.status).toBe(401);
  });
});

describe('POST /workspace/team/aufgabe', () => {
  test('posts the task into the direct message as the sender', async () => {
    const response = await call(gateway, 'POST', '/workspace/team/aufgabe', {
      body: { an: 'it', text: '  Bitte den Drucker prüfen  ' },
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: true,
      meldung: 'Aufgabe an Ida geschickt.',
    });
    expect(gateway.macro.directMessages).toEqual([
      { from: 'macro|vertrieb@example.test', to: 'macro|it@example.test' },
    ]);
    expect(gateway.macro.posted).toEqual([
      {
        channelId: 'dm-macro|it@example.test',
        senderId: 'macro|vertrieb@example.test',
        content: '📌 Aufgabe für Sie: Bitte den Drucker prüfen',
      },
    ]);
  });

  test('403 for a Macro user id instead of a person id', async () => {
    const response = await call(gateway, 'POST', '/workspace/team/aufgabe', {
      body: { an: 'macro|it@example.test', text: 'Hallo' },
    });
    expect(response.status).toBe(403);
  });

  test('refuses agents: 400 for a bot id, 403 for a mapped agent', async () => {
    const bot = await call(gateway, 'POST', '/workspace/team/aufgabe', {
      body: { an: 'bot|helper', text: 'Hallo' },
    });
    expect(bot.status).toBe(400);
    const mapped = await call(gateway, 'POST', '/workspace/team/aufgabe', {
      body: { an: 'helper', text: 'Hallo' },
    });
    expect(mapped.status).toBe(403);
    expect(gateway.macro.posted).toEqual([]);
  });

  test('cuts the text at 300 characters', async () => {
    await call(gateway, 'POST', '/workspace/team/aufgabe', {
      body: { an: 'it', text: 'x'.repeat(400) },
    });
    expect(gateway.macro.posted[0]?.content).toBe(
      `📌 Aufgabe für Sie: ${'x'.repeat(300)}`
    );
  });

  test('400 for an empty task', async () => {
    const response = await call(gateway, 'POST', '/workspace/team/aufgabe', {
      body: { an: 'it', text: '   ' },
    });
    expect(response.status).toBe(400);
  });

  test('403 for someone outside the Macro team, and for oneself', async () => {
    for (const an of ['outside1', 'vertrieb1']) {
      const response = await call(gateway, 'POST', '/workspace/team/aufgabe', {
        body: { an, text: 'Hallo' },
      });
      expect(response.status).toBe(403);
    }
    expect(gateway.macro.posted).toEqual([]);
  });

  test('403 without the chat screen, before Macro is asked for the team', async () => {
    const response = await call(gateway, 'POST', '/workspace/team/aufgabe', {
      session: 'einkauf',
      body: { an: 'it', text: 'Hallo' },
    });
    expect(response.status).toBe(403);
    const paths = gateway.macro.requests.map((r) => r.path);
    expect(paths).not.toContain('/auth/team');
    expect(gateway.macro.posted).toEqual([]);
  });

  test('502 when Macro refuses the message', async () => {
    gateway.macro.failPosts = true;
    const response = await call(gateway, 'POST', '/workspace/team/aufgabe', {
      body: { an: 'it', text: 'Hallo' },
    });
    expect(response.status).toBe(502);
  });

  test('401 without session', async () => {
    const response = await call(gateway, 'POST', '/workspace/team/aufgabe', {
      session: null,
      body: { an: 'it', text: 'Hallo' },
    });
    expect(response.status).toBe(401);
  });
});
