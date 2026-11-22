import { once } from 'node:events';
import { connect as connectTcp } from 'node:net';
import { LoroDoc } from 'loro-crdt';
import jwt from 'jsonwebtoken';
import type { Miniflare } from 'miniflare';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FromPeer, FromRemote, InitializeFromSnapshotRequest } from '../bebop/generated/schema';
import { intoFrames, Reassembler } from '../../../packages/collaboration/src/websocket/platform/framing/frames';
import {
  INTERNAL_API_SECRET,
  setupMiniflare,
  sleep,
  type SessionAccessStub,
  type SessionPrincipal,
} from './utils';

type Level = 'view' | 'comment' | 'edit' | 'owner' | null;
type Principal = { userId?: string; actor?: string; botScope?: string };

// One check every ten seconds on a five second alarm, plus the answer.
const REFRESH_BOUND_MS = 22_000;

let mf: Miniflare;
const levels = new Map<string, Map<string, Level>>();
const overrides = new Map<string, () => ReturnType<SessionAccessStub>>();
const requests: { id: string; principals: SessionPrincipal[]; key: unknown }[] = [];

beforeAll(async () => {
  mf = await setupMiniflare({
    sessionAccess(id, principals, headers) {
      requests.push({ id, principals, key: headers['x-document-storage-service-auth-key'] });
      const override = overrides.get(id);
      if (override) return override();
      const current = levels.get(id);
      return {
        status: 200,
        body: {
          access_levels: principals.map(
            ({ user_id, actor }) => current?.get(user_id ?? actor ?? 'anonymous') ?? null,
          ),
        },
      };
    },
  });
}, 60_000);

afterAll(async () => {
  await mf?.dispose();
});

const base = (id: string) => `http://localhost/document/${id}`;

function setLevel(id: string, principal: string, level: Level) {
  if (!levels.has(id)) levels.set(id, new Map());
  levels.get(id)!.set(principal, level);
}

function sign(id: string, { userId, actor, botScope }: Principal, level = 'edit') {
  return jwt.sign({
    document_id: id,
    user_id: userId,
    actor,
    bot_scope: botScope,
    access_level: level,
    exp: Math.floor(Date.now() / 1000) + 600,
  }, 'local');
}

/** Answers from `levels`, except for the principals named. */
function answerExcept(id: string, names: string[], answer: 'unavailable' | 'error') {
  overrides.set(id, () => {
    const { principals } = requests.filter((entry) => entry.id === id).at(-1)!;
    const name = ({ user_id, actor }: SessionPrincipal) => user_id ?? actor ?? 'anonymous';
    if (answer === 'error' && principals.some((principal) => names.includes(name(principal)))) {
      return { status: 500 };
    }
    return {
      status: 200,
      body: {
        access_levels: principals.map((principal) => names.includes(name(principal))
          ? 'unavailable'
          : levels.get(id)?.get(name(principal)) ?? null),
      },
    };
  });
}

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

async function seed() {
  const id = crypto.randomUUID();
  const doc = new LoroDoc();
  doc.getText('content').insert(0, 'seed');
  const response = await mf.dispatchFetch(`${base(id)}/initialize`, {
    method: 'POST',
    credentials: 'omit',
    headers: { 'x-internal-auth-key': INTERNAL_API_SECRET },
    body: InitializeFromSnapshotRequest.encode({ snapshot: doc.export({ mode: 'snapshot' }) }),
  });
  expect(response.status).toBe(200);
  doc.free();
  return id;
}

async function dial(id: string, token: string) {
  const response = await mf.dispatchFetch(`${base(id)}/connect?token=${token}`, {
    headers: { Upgrade: 'websocket' },
  });
  return response;
}

async function dialStatus(id: string, token: string) {
  const response = await dial(id, token);
  response.webSocket?.accept();
  response.webSocket?.close();
  return response.status;
}

/**
 * A client on the wire. Miniflare reports a close only once the TCP connection
 * has ended. This one sees the close frame itself and can send after it.
 */
async function open(id: string, token: string) {
  const url = await mf.ready;
  const tcp = connectTcp(Number(url.port), url.hostname);
  await once(tcp, 'connect');
  tcp.on('error', () => tcp.destroy());
  tcp.write([
    `GET /document/${id}/connect?token=${token} HTTP/1.1`,
    `Host: ${url.host}`,
    'Upgrade: websocket',
    'Connection: Upgrade',
    'Sec-WebSocket-Version: 13',
    'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==',
    '', '',
  ].join('\r\n'));

  let status = 0;
  let closeCode: number | undefined;
  let buffered = Buffer.alloc(0);
  const reassembler = new Reassembler();
  const received: (string | Uint8Array)[] = [];
  tcp.on('data', (chunk: Buffer) => {
    buffered = Buffer.concat([buffered, chunk]);
    if (!status) {
      const end = buffered.indexOf('\r\n\r\n');
      if (end < 0) return;
      status = Number(buffered.toString('latin1', 9, 12));
      buffered = buffered.subarray(end + 4);
      if (status !== 101) return;
    }
    while (buffered.length >= 2) {
      let length = buffered[1] & 0x7f;
      let start = 2;
      if (length === 126) {
        if (buffered.length < 4) return;
        length = buffered.readUInt16BE(2);
        start = 4;
      } else if (length === 127) {
        if (buffered.length < 10) return;
        length = Number(buffered.readBigUInt64BE(2));
        start = 10;
      }
      if (buffered.length < start + length) return;
      const opcode = buffered[0] & 0x0f;
      const payload = buffered.subarray(start, start + length);
      buffered = buffered.subarray(start + length);
      if (opcode === 1) received.push(payload.toString());
      else if (opcode === 2) {
        const message = reassembler.push(new Uint8Array(payload));
        if (message) received.push(new Uint8Array(message));
      } else if (opcode === 8) closeCode = payload.readUInt16BE(0);
    }
  });

  function sendFrame(opcode: number, payload: Uint8Array) {
    const long = payload.length > 125;
    if (payload.length > 0xffff) throw new Error('frame too large for this client');
    const header = Buffer.alloc(long ? 8 : 6);
    header[0] = 0x80 | opcode;
    header[1] = 0x80 | (long ? 126 : payload.length);
    if (long) header.writeUInt16BE(payload.length, 2);
    // The zero mask leaves the payload as it is.
    tcp.write(Buffer.concat([header, payload]));
  }

  // Not `expect.poll`: this helper also serves concurrent tests.
  for (let waited = 0; !received.length; waited += 25) {
    if ((status && status !== 101) || waited >= 5_000) {
      tcp.destroy();
      throw new Error(`no initial sync, status ${status}`);
    }
    await sleep(25);
  }
  const initial = FromRemote.decode(received[0] as Uint8Array);
  if (!initial.isRemoteInitialSync()) throw new Error('Expected initial snapshot');
  const doc = new LoroDoc();
  doc.import(initial.value.snapshot);
  return {
    received,
    closeCode: () => closeCode,
    ping: () => sendFrame(1, Buffer.from('ping')),
    write(text: string) {
      const from = doc.version();
      doc.getText('content').push(text);
      doc.commit();
      const update = doc.export({ mode: 'update', from });
      const message = FromPeer.fromPeerUpdate({ updates: [update], id: crypto.randomUUID() }).encode();
      for (const frame of intoFrames(new Uint8Array(message))) sendFrame(2, new Uint8Array(frame));
    },
    close() {
      tcp.destroy();
      doc.free();
    },
  };
}

/** Reads through the service API, so it needs no grant of its own. */
async function stored(id: string) {
  const response = await mf.dispatchFetch(`${base(id)}/snapshot`, {
    method: 'POST',
    credentials: 'omit',
    headers: { 'x-internal-auth-key': INTERNAL_API_SECRET },
  });
  expect(response.status).toBe(200);
  const doc = new LoroDoc();
  doc.import(new Uint8Array(await response.arrayBuffer()));
  const text = doc.getText('content').toString();
  doc.free();
  return text;
}

describe('session access at admission', () => {
  it('connects with the signed principal and the current level', async () => {
    const id = await seed();
    setLevel(id, 'user', 'edit');
    const client = await open(id, sign(id, { userId: 'user', actor: 'bot|agent' }));
    const request = requests.find((entry) => entry.id === id);
    expect(request?.key).toBe('local');
    expect(request?.principals).toEqual([{ user_id: 'user', actor: 'bot|agent' }]);
    client.write('!');
    await expect.poll(() => stored(id)).toBe('seed!');
    client.close();
  });

  it.each(['team', 'user', 'agent'])('asks for the %s scope a bot token was minted with', async (botScope) => {
    const id = await seed();
    setLevel(id, 'user', 'edit');
    const client = await open(id, sign(id, { userId: 'user', actor: 'bot|agent', botScope }));
    expect(requests.find((entry) => entry.id === id)?.principals)
      .toEqual([{ user_id: 'user', actor: 'bot|agent', bot_scope: botScope }]);
    client.close();
  });

  it('looks up only tokens for the requested document', async () => {
    const id = await seed();
    const other = await seed();
    setLevel(other, 'user', 'edit');
    const token = sign(other, { userId: 'user' });
    expect(await dialStatus(id, token)).not.toBe(101);
    const raw = await mf.dispatchFetch(`${base(id)}/raw`, { headers: bearer(token) });
    expect(raw.ok).toBe(false);
    expect(requests.filter((entry) => entry.id === id || entry.id === other)).toEqual([]);
  });

  it('keeps one failed check from refusing others', async () => {
    const id = await seed();
    setLevel(id, 'user', 'edit');
    answerExcept(id, ['failing'], 'error');
    expect(await dialStatus(id, sign(id, { userId: 'failing' }))).toBe(503);
    expect(await dialStatus(id, sign(id, { userId: 'user' }))).toBe(101);
  });

  it('keeps one failed check from refusing the next one', async () => {
    const id = await seed();
    setLevel(id, 'user', 'edit');
    overrides.set(id, () => ({ status: 500 }));
    const token = sign(id, { userId: 'user' });
    expect(await dialStatus(id, token)).toBe(503);
    overrides.delete(id);
    expect(await dialStatus(id, token)).toBe(101);
  });

  it('rejects a connect without current access', async () => {
    const id = await seed();
    expect(await dialStatus(id, sign(id, { userId: 'user' }))).toBe(401);
  });

  it('checks anonymous and actor-only sessions', async () => {
    const id = await seed();
    const anonymous = sign(id, {}, 'view');
    const bot = sign(id, { actor: 'bot|team' });
    expect(await dialStatus(id, anonymous)).toBe(401);
    expect(await dialStatus(id, bot)).toBe(401);
    setLevel(id, 'anonymous', 'view');
    setLevel(id, 'bot|team', 'edit');
    expect(await dialStatus(id, anonymous)).toBe(101);
    expect(await dialStatus(id, bot)).toBe(101);
  });

  it('uses the lower of the signed and the current level', async () => {
    const id = await seed();
    setLevel(id, 'lowered', 'view');
    setLevel(id, 'signed-view', 'owner');
    const lowered = await open(id, sign(id, { userId: 'lowered' }, 'edit'));
    const signedView = await open(id, sign(id, { userId: 'signed-view' }, 'view'));
    lowered.write('a');
    signedView.write('b');
    await sleep(500);
    expect(await stored(id)).toBe('seed');
    lowered.close();
    signedView.close();
  });

  it('applies the current level to document requests', async () => {
    const id = await seed();
    const token = sign(id, { userId: 'user' }, 'edit');
    setLevel(id, 'user', 'edit');
    const state = await mf.dispatchFetch(`${base(id)}/state`, { headers: bearer(token) });
    expect(state.status).toBe(200);
    const { snapshot, revision } = await state.json() as { snapshot: string; revision: string };
    const doc = new LoroDoc();
    doc.import(Buffer.from(snapshot, 'base64'));
    const from = doc.version();
    doc.getText('content').push('!');
    doc.commit();
    const body = JSON.stringify({
      expectedRevision: revision,
      update: Buffer.from(doc.export({ mode: 'update', from })).toString('base64'),
    });
    doc.free();
    const update = () => mf.dispatchFetch(`${base(id)}/update`, {
      method: 'POST',
      credentials: 'omit',
      headers: { ...bearer(token), 'Content-Type': 'application/json' },
      body,
    });

    setLevel(id, 'user', 'view');
    expect((await update()).status).toBe(403);
    expect((await mf.dispatchFetch(`${base(id)}/raw`, { headers: bearer(token) })).status).toBe(200);

    setLevel(id, 'user', null);
    expect((await update()).status).toBe(401);
    for (const action of ['state', 'raw', 'metadata', 'active_peers']) {
      expect((await mf.dispatchFetch(`${base(id)}/${action}`, { headers: bearer(token) })).status, action)
        .toBe(401);
    }
    const read = await mf.dispatchFetch(`${base(id)}/snapshot`, { method: 'POST', credentials: 'omit', headers: bearer(token) });
    expect(read.status).toBe(401);
    expect(await stored(id)).toBe('seed');
  });

  it('requires current edit access to initialize', async () => {
    const id = crypto.randomUUID();
    setLevel(id, 'user', 'view');
    const doc = new LoroDoc();
    const response = await mf.dispatchFetch(`${base(id)}/initialize`, {
      method: 'POST',
      credentials: 'omit',
      headers: bearer(sign(id, { userId: 'user' })),
      body: InitializeFromSnapshotRequest.encode({ snapshot: doc.export({ mode: 'snapshot' }) }),
    });
    doc.free();
    expect(response.status).toBe(401);
  });

  it('requires current access to copy', async () => {
    const id = await seed();
    const response = await mf.dispatchFetch(`${base(id)}/copy`, {
      method: 'POST',
      credentials: 'omit',
      headers: { ...bearer(sign(id, { userId: 'user' })), 'Content-Type': 'application/json' },
      body: JSON.stringify({ target_document_id: crypto.randomUUID() }),
    });
    expect(response.status).toBe(401);
    expect(requests.filter((entry) => entry.id === id)).toHaveLength(1);
  });

  it.each([
    ['server error', () => ({ status: 500 })],
    ['unknown route', () => ({ status: 404 })],
    ['rejected service key', () => ({ status: 401 })],
    ['short answer', () => ({ status: 200, body: { access_levels: [] } })],
    ['unknown level', () => ({ status: 200, body: { access_levels: ['everything'] } })],
    ['unresolved principal', () => ({ status: 200, body: { access_levels: ['unavailable'] } })],
    ['no answer', () => sleep(3_000).then(() => ({ status: 500 }))],
  ] as const)('reports %s as unavailable', async (_name, reply) => {
    const id = await seed();
    overrides.set(id, reply as () => ReturnType<SessionAccessStub>);
    expect(await dialStatus(id, sign(id, { userId: 'user' }))).toBe(503);
    const raw = await mf.dispatchFetch(`${base(id)}/raw`, { headers: bearer(sign(id, { userId: 'user' })) });
    expect(raw.status).toBe(503);
  }, 15_000);

  it('serves internal callers without a check', async () => {
    const id = await seed();
    overrides.set(id, () => ({ status: 500 }));
    expect(await stored(id)).toBe('seed');
    expect(requests.filter((entry) => entry.id === id)).toEqual([]);
  });

  it('keeps open sessions responsive while a connect is checked', async () => {
    const id = await seed();
    setLevel(id, 'user', 'edit');
    const client = await open(id, sign(id, { userId: 'user' }));
    overrides.set(id, () => sleep(1_500).then(() => ({ status: 200, body: { access_levels: ['edit'] } })));
    const second = dialStatus(id, sign(id, { userId: 'second' }));
    await sleep(200);
    const started = Date.now();
    client.ping();
    await expect.poll(() => client.received.includes('pong'), { interval: 25 }).toBe(true);
    expect(Date.now() - started).toBeLessThan(700);
    expect(await second).toBe(101);
    client.close();
  });
});

describe.concurrent('session access refresh', () => {
  it('ends a session without access', async ({ expect }) => {
    const id = await seed();
    setLevel(id, 'user', 'edit');
    const token = sign(id, { userId: 'user' });
    const client = await open(id, token);
    setLevel(id, 'user', null);
    await expect.poll(client.closeCode, { timeout: REFRESH_BOUND_MS, interval: 250 }).toBe(1008);
    client.write('!');
    await sleep(500);
    expect(await dialStatus(id, token)).toBe(401);
    expect(await stored(id)).toBe('seed');
    client.close();
  }, 40_000);

  it('ends a silent reader and stops delivering to it', async ({ expect }) => {
    const id = await seed();
    setLevel(id, 'writer', 'edit');
    setLevel(id, 'reader', 'view');
    const writer = await open(id, sign(id, { userId: 'writer' }));
    const reader = await open(id, sign(id, { userId: 'reader' }, 'view'));
    writer.write('1');
    await expect.poll(() => reader.received.length).toBe(2);
    setLevel(id, 'reader', null);
    await expect.poll(reader.closeCode, { timeout: REFRESH_BOUND_MS, interval: 250 }).toBe(1008);
    writer.write('2');
    await expect.poll(() => stored(id)).toBe('seed12');
    await sleep(300);
    expect(reader.received.length).toBe(2);
    expect(writer.closeCode()).toBeUndefined();
    writer.close();
    reader.close();
  }, 40_000);

  it('ends a session whose level was lowered and reconnects at that level', async ({ expect }) => {
    const id = await seed();
    setLevel(id, 'user', 'edit');
    const token = sign(id, { userId: 'user' });
    const client = await open(id, token);
    setLevel(id, 'user', 'view');
    await expect.poll(client.closeCode, { timeout: REFRESH_BOUND_MS, interval: 250 }).toBe(1008);
    client.write('!');
    client.close();
    const again = await open(id, token);
    again.write('!');
    await sleep(500);
    expect(await stored(id)).toBe('seed');
    again.close();
  }, 40_000);

  it('keeps checking while connects fail', async ({ expect }) => {
    const id = await seed();
    setLevel(id, 'user', 'edit');
    const client = await open(id, sign(id, { userId: 'user' }));
    answerExcept(id, ['failing'], 'error');
    setLevel(id, 'user', null);
    const failing = sign(id, { userId: 'failing' });
    const until = Date.now() + REFRESH_BOUND_MS;
    while (Date.now() < until && !client.closeCode()) {
      await dialStatus(id, failing);
      await sleep(100);
    }
    expect(client.closeCode()).toBe(1008);
    client.close();
  }, 50_000);

  it('admits a connect after a failed refresh', async ({ expect }) => {
    const id = await seed();
    setLevel(id, 'user', 'edit');
    const token = sign(id, { userId: 'user' });
    const client = await open(id, token);
    overrides.set(id, () => ({ status: 500 }));
    const count = () => requests.filter((entry) => entry.id === id).length;
    const before = count();
    await expect.poll(count, { timeout: REFRESH_BOUND_MS, interval: 100 }).toBeGreaterThan(before);
    await sleep(300);
    overrides.delete(id);
    expect(await dialStatus(id, token)).toBe(101);
    client.close();
  }, 40_000);

  it('applies the answers it has when one principal is unresolved', async ({ expect }) => {
    const id = await seed();
    for (const user of ['leaving', 'steady', 'unresolved']) setLevel(id, user, 'edit');
    const leaving = await open(id, sign(id, { userId: 'leaving' }));
    const steady = await open(id, sign(id, { userId: 'steady' }));
    const unresolved = await open(id, sign(id, { userId: 'unresolved' }));
    answerExcept(id, ['unresolved'], 'unavailable');
    setLevel(id, 'leaving', null);
    await expect.poll(leaving.closeCode, { timeout: REFRESH_BOUND_MS, interval: 250 }).toBe(1008);
    expect(unresolved.closeCode()).toBeUndefined();
    await expect.poll(unresolved.closeCode, { timeout: 110_000, interval: 500 }).toBe(1008);
    await sleep(6_000);
    expect(steady.closeCode()).toBeUndefined();
    steady.write('!');
    await expect.poll(() => stored(id)).toBe('seed!');
    leaving.close();
    steady.close();
    unresolved.close();
  }, 170_000);

  it('asks once for each principal of a document', async ({ expect }) => {
    const id = await seed();
    setLevel(id, 'user', 'edit');
    const token = sign(id, { userId: 'user' });
    const first = await open(id, token);
    const second = await open(id, token);
    const connected = requests.filter((entry) => entry.id === id).length;
    const refreshes = () => requests.filter((entry) => entry.id === id).slice(connected);
    await expect.poll(() => refreshes().length, { timeout: REFRESH_BOUND_MS, interval: 250 })
      .toBeGreaterThan(0);
    expect(refreshes()[0].principals).toHaveLength(1);
    expect(first.closeCode()).toBeUndefined();
    expect(second.closeCode()).toBeUndefined();
    first.close();
    second.close();
  }, 40_000);

  it('keeps a session through a short outage', async ({ expect }) => {
    const id = await seed();
    setLevel(id, 'user', 'edit');
    const client = await open(id, sign(id, { userId: 'user' }));
    overrides.set(id, () => ({ status: 500 }));
    await sleep(25_000);
    expect(client.closeCode()).toBeUndefined();
    client.write('!');
    await expect.poll(() => stored(id)).toBe('seed!');
    overrides.delete(id);
    await sleep(17_000);
    expect(client.closeCode()).toBeUndefined();
    client.close();
  }, 70_000);

  it('keeps a verified session beyond one grace period', async ({ expect }) => {
    const id = await seed();
    setLevel(id, 'user', 'edit');
    const client = await open(id, sign(id, { userId: 'user' }));
    await sleep(105_000);
    expect(client.closeCode()).toBeUndefined();
    client.write('!');
    await expect.poll(() => stored(id)).toBe('seed!');
    client.close();
  }, 130_000);

  it('ends a session when checks fail for the whole grace period', async ({ expect }) => {
    const id = await seed();
    setLevel(id, 'user', 'edit');
    const client = await open(id, sign(id, { userId: 'user' }));
    overrides.set(id, () => ({ status: 500 }));
    await expect.poll(client.closeCode, { timeout: 110_000, interval: 500 }).toBe(1008);
    client.write('!');
    await sleep(500);
    expect(await stored(id)).toBe('seed');
    client.close();
  }, 130_000);
});
