import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { DemoSocketSide } from '../../../runtime/realtime';
import { handleDemoRequest } from '../../../runtime/router';
import { loadDemoSeeds, seedWorld } from '../../../seed';
import { NOVA_IDS, NOVA_USER_ID } from '../../../seed/agent-teammates';
import { setDemoStore } from '../../../store/current';
import { ids } from '../../../store/ids';
import { DemoStore } from '../../../store/store';
import { loadDemoDomains } from '../..';
import { harnessesTable, updateComputer } from '../../auth/computers-model';
import { commsTables } from '../../channels-calls-notifications/model';
import { resetScreens, serveScreenSocket } from './screen';
import { desktopSnapshot } from './screen-registry';

const HARNESS = ids.uuid(NOVA_IDS.harness);

beforeAll(async () => {
  for (const failures of await Promise.all([
    loadDemoSeeds(),
    loadDemoDomains(),
  ])) {
    expect(
      failures.filter(({ module }) => /ai-agents|auth|channels/.test(module))
    ).toEqual([]);
  }
}, 120_000);

afterEach(() => {
  resetScreens();
  vi.useRealTimers();
});

async function demoStore() {
  const store = new DemoStore('de');
  const world = seedWorld('de', new Date());
  await store.load({
    locale: 'de',
    version: world.version,
    seed: () => world,
    hooks: [],
  });
  setDemoStore(store);
  return store;
}

async function ticket(harnessId = HARNESS) {
  const response = await handleDemoRequest(
    new Request(
      `https://demo.invalid/agent-harness/computers/${harnessId}/screen/tickets`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          transport: 'vnc',
          surface: 'desktop',
          mode: 'drive',
        }),
      }
    )
  );
  return response;
}

/** The server side of a screen socket, with what it sent. */
function fakeSocket(path: string, ticketId: string) {
  const url = new URL(`wss://demo.invalid${path}?ticket=${ticketId}`);
  const messageListeners = new Set<(data: unknown) => void>();
  const closeListeners = new Set<
    (event: { code: number; reason: string }) => void
  >();
  const text: Record<string, unknown>[] = [];
  const binary: Uint8Array[] = [];
  let open = true;
  const socket: DemoSocketSide = {
    url,
    path: url.pathname,
    protocols: [],
    protocol: '',
    get isOpen() {
      return open;
    },
    send(data) {
      if (typeof data === 'string') text.push(JSON.parse(data));
      else if (ArrayBuffer.isView(data)) {
        binary.push(
          new Uint8Array(data.buffer, data.byteOffset, data.byteLength).slice()
        );
      }
    },
    close() {
      if (!open) return;
      open = false;
      for (const listener of closeListeners)
        listener({ code: 1000, reason: '' });
    },
    onMessage(listener) {
      messageListeners.add(listener as (data: unknown) => void);
      return () => messageListeners.delete(listener as (data: unknown) => void);
    },
    onClose(listener) {
      closeListeners.add(listener);
      return () => closeListeners.delete(listener);
    },
  };
  return {
    socket,
    text,
    binary,
    client(data: string | Uint8Array) {
      for (const listener of messageListeners) listener(data);
    },
    control(message: Record<string, unknown>) {
      this.client(JSON.stringify(message));
    },
    lastState() {
      return text.filter((message) => message.type === 'state').at(-1);
    },
  };
}

async function open(store: DemoStore) {
  const minted = await (await ticket()).json();
  const socket = fakeSocket(
    `/agent-harness${minted.url}`,
    encodeURIComponent(minted.ticket)
  );
  await serveScreenSocket(socket.socket, store);
  return { socket, minted };
}

function handshake(socket: ReturnType<typeof fakeSocket>) {
  socket.client(new TextEncoder().encode('RFB 003.008\n'));
  socket.client(new Uint8Array([1]));
  socket.client(new Uint8Array([1]));
}

function key(socket: ReturnType<typeof fakeSocket>, character: string) {
  const message = new Uint8Array(8);
  const view = new DataView(message.buffer);
  message[0] = 4;
  message[1] = 1;
  view.setUint32(4, character.codePointAt(0)!);
  socket.client(message);
}

function pointer(
  socket: ReturnType<typeof fakeSocket>,
  x: number,
  y: number,
  buttons: number
) {
  const message = new Uint8Array(6);
  const view = new DataView(message.buffer);
  message[0] = 5;
  message[1] = buttons;
  view.setUint16(2, x);
  view.setUint16(4, y);
  socket.client(message);
}

describe('agent screen', () => {
  it('mints a ticket for a computer the viewer owns, and 404s otherwise', async () => {
    await demoStore();
    const response = await ticket();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ticket: expect.any(String),
      url: `/computers/${HARNESS}/screen/ws`,
      expiresAt: expect.any(String),
    });
    expect((await ticket('no-such-harness')).status).toBe(404);
  });

  it('serves state and an RFB stream, and redeems a ticket once', async () => {
    const store = await demoStore();
    const { socket, minted } = await open(store);
    expect(socket.lastState()).toEqual({
      type: 'state',
      driver: null,
      agentHeld: false,
      waking: false,
      drivingHere: false,
      leaseId: null,
      transport: 'vnc',
      viewers: 1,
    });
    expect(new TextDecoder().decode(socket.binary[0])).toBe('RFB 003.008\n');
    handshake(socket);
    const init = socket.binary.at(-1)!;
    const view = new DataView(init.buffer);
    expect([view.getUint16(0), view.getUint16(2)]).toEqual([1280, 800]);
    expect(new TextDecoder().decode(init.subarray(24))).toBe('Nova');

    const again = fakeSocket(`/agent-harness${minted.url}`, minted.ticket);
    await serveScreenSocket(again.socket, store);
    expect(again.text).toEqual([{ type: 'ended', reason: 'accessRevoked' }]);
    expect(again.socket.isOpen).toBe(false);
  });

  it('lets the owner take over, type, and hand back with a note', async () => {
    const store = await demoStore();
    // The agent's clock only: requests still use real timers.
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    const { socket } = await open(store);
    handshake(socket);

    // Watching: input does not reach the desktop.
    key(socket, '#');
    expect(
      Object.values(desktopSnapshot(HARNESS)!.fields).join('')
    ).not.toContain('#');

    socket.control({ type: 'takeOver' });
    const driving = socket.lastState()!;
    expect(driving).toMatchObject({
      driver: { isYou: true },
      agentHeld: true,
      drivingHere: true,
      leaseId: expect.any(String),
    });

    // The note field covers the middle of the screen.
    pointer(socket, 640, 470, 1);
    pointer(socket, 640, 470, 0);
    for (const character of '#ok') key(socket, character);
    const typed = desktopSnapshot(HARNESS)!;
    expect(typed.focused).toBe('note');
    expect(typed.fields.note).toMatch(/#ok$/);

    // The agent is held while the person drives.
    const held = JSON.stringify(typed.fields);
    vi.advanceTimersByTime(3000);
    expect(JSON.stringify(desktopSnapshot(HARNESS)!.fields)).toBe(held);

    socket.control({ type: 'handBack', note: 'Bitte Express', leaseId: 'old' });
    expect(socket.text.at(-2)).toMatchObject({
      type: 'error',
      code: 'staleHandBack',
    });

    socket.control({
      type: 'handBack',
      note: 'Bitte Express',
      leaseId: driving.leaseId,
    });
    expect(socket.lastState()).toMatchObject({
      driver: null,
      agentHeld: false,
    });
    const reply = commsTables(store)
      .messages.list()
      .find(
        (message) =>
          message.senderId === NOVA_USER_ID &&
          message.content.includes('Bitte Express')
      );
    expect(reply).toBeDefined();

    // The agent works on, keeps what the person typed and sends the order.
    vi.advanceTimersByTime(40_000);
    expect(desktopSnapshot(HARNESS)!.orders).toContainEqual(
      expect.objectContaining({
        byPerson: true,
        note: expect.stringMatching(/#ok$/),
      })
    );

    socket.control({ type: 'stop' });
    expect(socket.text.at(-1)).toEqual({ type: 'ended', reason: 'stopped' });
    expect(socket.socket.isOpen).toBe(false);
    expect(desktopSnapshot(HARNESS)!.viewers).toBe(0);
  });

  it('refuses to let a viewer without owner access drive', async () => {
    const store = await demoStore();
    const { socket } = await open(store);
    harnessesTable(store).update(HARNESS, { access: 'read' });
    socket.control({ type: 'takeOver' });
    expect(socket.text.at(-1)).toMatchObject({
      type: 'error',
      code: 'driveNotAllowed',
    });
  });

  it('ends at once when the computer is off', async () => {
    const store = await demoStore();
    updateComputer(store, ids.uuid(NOVA_IDS.computer), { poweredOn: false });
    const { socket } = await open(store);
    expect(socket.text).toEqual([{ type: 'ended', reason: 'computerOff' }]);
  });
});
