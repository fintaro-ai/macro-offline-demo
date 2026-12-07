/**
 * An agent computer's screen, offline: the ticket the viewer mints
 * (`POST /agent-harness/computers/:harnessId/screen/tickets`) and the screen
 * socket that redeems it. The socket speaks what the harness speaks: JSON
 * control frames (`state`, `error`, `ended`; the viewer's `takeOver`,
 * `handBack`, `stop`, `visibility`) and an RFB 3.8 stream (`screen-rfb.ts`)
 * for the app's own noVNC viewer, showing a desktop the demo draws
 * (`screen-desktop.ts`, loaded when a screen opens).
 *
 * The agent works on its desktop (enters purchase orders in a supplier
 * portal) until a viewer takes over: then it pauses and input from that
 * viewer's socket, and only that one, reaches the desktop. Handing back
 * resumes the agent, which keeps what the person typed and answers in its
 * DM with the note.
 */
import { type DemoSocketSide, registerSocket } from '../../../runtime/realtime';
import { status } from '../../../runtime/reply';
import { getDemoStore } from '../../../store/current';
import type { DemoStore } from '../../../store/store';
import { computerOfHarness, harnessesTable } from '../../auth/computers-model';
import { users } from '../../auth/model';
import { directMessageChannelId } from '../../channels-calls-notifications/channels';
import { postMessage } from '../../channels-calls-notifications/messages';
import { viewerId } from '../../channels-calls-notifications/model';
import { domainRoutes } from '../shared/routes';
import type { AgentDesktop, FieldId } from './screen-desktop';
import { publishDesktop } from './screen-registry';
import { createRfbServer, type RfbServer } from './screen-rfb';

/** The socket path's start; the harness id and `/screen/ws` follow. */
export const SCREEN_SOCKET_PREFIX = '/agent-harness/computers/';
const TICKET_TTL_MS = 60_000;
const TICK_MS = 40;
/** A frame budget: a tick never advances the agent by more than this. */
const MAX_STEP_MS = 100;
const TYPE_MS = 70;

const KEYSYM_BACKSPACE = 0xff08;
const KEYSYM_TAB = 0xff09;
const KEYSYM_RETURN = 0xff0d;

type Ticket = { harnessId: string; expiresAt: number };

const TICKETS = new Map<string, Ticket>();

// --- the agent at work -----------------------------------------------------

type Op =
  | { kind: 'move'; x: number; y: number; ms: number }
  | { kind: 'click' }
  | { kind: 'type'; field: FieldId; text: string }
  | { kind: 'wait'; ms: number }
  | { kind: 'reset' };

type Running = {
  op: Op;
  elapsed: number;
  from: { x: number; y: number };
  typed: number;
};

/** Moves the cursor, clicks and types, one order after the other. */
export class AgentWorker {
  #ops: Op[] = [];
  #running: Running | undefined;
  #plan = 0;

  constructor(
    private readonly desktop: AgentDesktop,
    private readonly plans: typeof import('./screen-desktop').ORDER_PLANS,
    private readonly target: typeof import('./screen-desktop').SEND_BUTTON
  ) {}

  /** Starts over with the next order: after the person sent one themselves. */
  restart() {
    this.#running = undefined;
    this.#ops = [{ kind: 'reset' }, { kind: 'wait', ms: 600 }];
  }

  #planNext() {
    const desktop = this.desktop;
    const plan = this.plans[this.#plan % this.plans.length]!;
    this.#plan += 1;
    const values: [FieldId, string][] = [
      ['item', desktop.text(plan.item)],
      ['sku', plan.sku],
      ['quantity', plan.quantity],
      ['date', desktop.deliveryDate()],
      ['note', desktop.text(plan.note)],
    ];
    for (const [index, [field, text]] of values.entries()) {
      const at = desktop.fieldTarget(field);
      this.#ops.push(
        { kind: 'move', x: at.x, y: at.y, ms: index === 0 ? 700 : 500 },
        { kind: 'click' },
        { kind: 'type', field, text },
        { kind: 'wait', ms: 250 }
      );
    }
    this.#ops.push(
      {
        kind: 'move',
        x: this.target.x + this.target.width / 2,
        y: this.target.y + this.target.height / 2,
        ms: 600,
      },
      { kind: 'wait', ms: 300 },
      { kind: 'click' },
      { kind: 'wait', ms: 2200 },
      { kind: 'reset' },
      { kind: 'wait', ms: 1200 }
    );
  }

  /** Advances the agent by `dt` milliseconds. */
  step(dt: number) {
    const desktop = this.desktop;
    if (!this.#running) {
      if (this.#ops.length === 0) this.#planNext();
      this.#running = {
        op: this.#ops.shift()!,
        elapsed: 0,
        from: { ...desktop.cursor },
        typed: 0,
      };
    }
    const running = this.#running;
    running.elapsed += Math.min(dt, MAX_STEP_MS);
    const op = running.op;
    let done = true;
    if (op.kind === 'move') {
      const t = Math.min(1, running.elapsed / op.ms);
      const eased = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
      const dx = op.x - running.from.x;
      const dy = op.y - running.from.y;
      // A slight arc, as a hand moves a mouse.
      const bow =
        Math.sin(Math.PI * eased) * Math.min(40, Math.hypot(dx, dy) / 8);
      const length = Math.hypot(dx, dy) || 1;
      desktop.moveCursor(
        running.from.x + dx * eased - (dy / length) * bow,
        running.from.y + dy * eased + (dx / length) * bow
      );
      done = t >= 1;
    } else if (op.kind === 'click') {
      desktop.click(desktop.cursor.x, desktop.cursor.y);
    } else if (op.kind === 'type') {
      const field = desktop.field(op.field);
      // What the person typed stays.
      if (!field.byPerson) {
        if (desktop.focused !== op.field) desktop.focus(op.field);
        const want = Math.min(
          op.text.length,
          Math.floor(running.elapsed / TYPE_MS)
        );
        const characters = Array.from(op.text);
        while (running.typed < want && running.typed < characters.length) {
          desktop.type(characters[running.typed]!);
          running.typed += 1;
        }
        done = running.typed >= characters.length;
      }
    } else if (op.kind === 'wait') {
      done = running.elapsed >= op.ms;
    } else {
      desktop.hideToast();
      desktop.clearForm();
    }
    if (done) this.#running = undefined;
  }
}

// --- one screen per harness, shared by its sockets --------------------------

type Connection = {
  socket: DemoSocketSide;
  rfb: RfbServer;
  buttons: number;
  /** Control, Alt, Meta and Super keys held: a shortcut types nothing. */
  modifiers: Set<number>;
};

/** Control, Meta, Alt and Super, left and right. */
const MODIFIER_KEYSYMS = new Set([
  0xffe3, 0xffe4, 0xffe7, 0xffe8, 0xffe9, 0xffea, 0xffeb, 0xffec,
]);

type Lease = { connection: Connection; leaseId: string; orders: number };

type Screen = {
  harnessId: string;
  desktop: AgentDesktop;
  agent: AgentWorker;
  connections: Set<Connection>;
  lease: Lease | null;
  timer: ReturnType<typeof setInterval> | undefined;
  last: number;
};

const SCREENS = new Map<string, Promise<Screen>>();

function harnessOf(store: DemoStore, harnessId: string) {
  return harnessesTable(store).get(harnessId);
}

function agentName(store: DemoStore, harnessId: string): string {
  const harness = harnessOf(store, harnessId);
  const agentUser = harness?.team_agent_user_id
    ? users(store).get(harness.team_agent_user_id)
    : undefined;
  return agentUser?.firstName || harness?.name || 'Agent';
}

async function openScreen(
  store: DemoStore,
  harnessId: string
): Promise<Screen> {
  const desktopModule = await import('./screen-desktop');
  const desktop = new desktopModule.AgentDesktop(
    store.locale === 'de' ? 'de' : 'en',
    agentName(store, harnessId)
  );
  const screen: Screen = {
    harnessId,
    desktop,
    agent: new AgentWorker(
      desktop,
      desktopModule.ORDER_PLANS,
      desktopModule.SEND_BUTTON
    ),
    connections: new Set(),
    lease: null,
    timer: undefined,
    last: Date.now(),
  };
  desktop.onChange((rect) => {
    for (const connection of screen.connections)
      connection.rfb.invalidate(rect);
  });
  publishDesktop(harnessId, () => ({
    fields: Object.fromEntries(
      desktop.fields.map((field) => [field.id, field.value])
    ),
    focused: desktop.focused,
    orders: desktop.orders.map(({ number, item, note, byPerson }) => ({
      number,
      item,
      note,
      byPerson,
    })),
    driving: screen.lease !== null,
    viewers: screen.connections.size,
  }));
  return screen;
}

function screenFor(store: DemoStore, harnessId: string): Promise<Screen> {
  let screen = SCREENS.get(harnessId);
  if (!screen) {
    screen = openScreen(store, harnessId);
    SCREENS.set(harnessId, screen);
  }
  return screen;
}

function run(screen: Screen) {
  if (screen.timer !== undefined) return;
  screen.last = Date.now();
  screen.timer = setInterval(() => {
    const now = Date.now();
    const dt = now - screen.last;
    screen.last = now;
    screen.desktop.tick();
    // A viewer who took over holds the agent.
    if (!screen.lease) screen.agent.step(dt);
  }, TICK_MS);
}

function pause(screen: Screen) {
  if (screen.timer === undefined) return;
  clearInterval(screen.timer);
  screen.timer = undefined;
}

function sendState(screen: Screen, store: DemoStore) {
  const viewer = users(store).get(viewerId(store));
  for (const connection of screen.connections) {
    const here = screen.lease?.connection === connection;
    connection.socket.send(
      JSON.stringify({
        type: 'state',
        driver: screen.lease
          ? { name: viewer?.firstName || null, isYou: true }
          : null,
        agentHeld: screen.lease !== null,
        waking: false,
        drivingHere: here,
        leaseId: here ? screen.lease!.leaseId : null,
        transport: 'vnc',
        viewers: screen.connections.size,
      })
    );
  }
}

function sendError(connection: Connection, code: string, message = '') {
  connection.socket.send(JSON.stringify({ type: 'error', code, message }));
}

/** The agent answers the hand-back in its DM, quoting the note. */
function postHandBack(
  store: DemoStore,
  harnessId: string,
  note: string | null
) {
  const agentUserId = harnessOf(store, harnessId)?.team_agent_user_id;
  if (!agentUserId) return;
  const channelId = directMessageChannelId(store, viewerId(store), agentUserId);
  if (!channelId) return;
  const german = store.locale === 'de';
  const quoted = note?.trim();
  const content = quoted
    ? german
      ? `Danke, ich mache weiter. Ihre Notiz: „${quoted}“`
      : `Thanks, I’ll take it from here. Your note: “${quoted}”`
    : german
      ? 'Danke, ich mache weiter.'
      : 'Thanks, I’ll take it from here.';
  postMessage(store, {
    parent: { type: 'channel', id: channelId },
    senderId: agentUserId,
    content,
  });
}

function release(screen: Screen, store: DemoStore, note: string | null) {
  const lease = screen.lease;
  if (!lease) return;
  screen.lease = null;
  // The person sent an order while driving: the agent starts the next one.
  if (screen.desktop.orderCount !== lease.orders) screen.agent.restart();
  screen.last = Date.now();
  postHandBack(store, screen.harnessId, note);
}

/** Desktop input from the RFB stream, applied only for the driving socket. */
function applyKey(desktop: AgentDesktop, keysym: number) {
  if (keysym === KEYSYM_BACKSPACE) return desktop.backspace(true);
  if (keysym === KEYSYM_TAB) return desktop.focusNext();
  if (keysym === KEYSYM_RETURN) {
    if (desktop.focused === 'note') desktop.type(' ', true);
    else desktop.focusNext();
    return;
  }
  let codePoint: number | undefined;
  if (keysym >= 0x20 && keysym <= 0x7e) codePoint = keysym;
  else if (keysym >= 0xa0 && keysym <= 0xff) codePoint = keysym;
  else if (keysym >= 0x0100_0000 && keysym <= 0x0110_ffff) {
    codePoint = keysym - 0x0100_0000;
  }
  if (codePoint !== undefined)
    desktop.type(String.fromCodePoint(codePoint), true);
}

function control(
  screen: Screen,
  store: DemoStore,
  connection: Connection,
  text: string
) {
  let message: { type?: unknown; note?: unknown; leaseId?: unknown };
  try {
    message = JSON.parse(text);
  } catch {
    sendError(connection, 'badMessage');
    return;
  }
  if (message.type === 'visibility') return;
  if (message.type === 'takeOver') {
    if (harnessOf(store, screen.harnessId)?.access !== 'owner') {
      sendError(connection, 'driveNotAllowed');
      return;
    }
    // The same person in another tab: the drive moves here.
    screen.lease = {
      connection,
      leaseId: crypto.randomUUID(),
      orders: screen.lease?.orders ?? screen.desktop.orderCount,
    };
    sendState(screen, store);
    return;
  }
  if (message.type === 'handBack') {
    const lease = screen.lease;
    if (
      !lease ||
      lease.connection !== connection ||
      (typeof message.leaseId === 'string' && message.leaseId !== lease.leaseId)
    ) {
      sendError(connection, 'staleHandBack');
      sendState(screen, store);
      return;
    }
    release(
      screen,
      store,
      typeof message.note === 'string' ? message.note : null
    );
    sendState(screen, store);
    return;
  }
  if (message.type === 'stop') {
    connection.socket.send(
      JSON.stringify({ type: 'ended', reason: 'stopped' })
    );
    connection.socket.close(1000, 'stopped');
    return;
  }
  sendError(connection, 'badMessage');
}

/** The page's WebSocket hands the server what the client sent, as is. */
function toBytes(data: unknown): Uint8Array | undefined {
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (ArrayBuffer.isView(data)) {
    return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  }
  return undefined;
}

function end(socket: DemoSocketSide, reason: string) {
  socket.send(JSON.stringify({ type: 'ended', reason }));
  socket.close(1000, reason);
}

/** Serves one screen socket; exported for tests. */
export async function serveScreenSocket(
  socket: DemoSocketSide,
  store: DemoStore
): Promise<void> {
  // Bytes that arrive while the desktop loads wait their turn.
  const early: unknown[] = [];
  let deliver: ((data: unknown) => void) | undefined;
  const stopListening = socket.onMessage((data) => {
    if (deliver) deliver(data);
    else early.push(data);
  });

  const harnessId = decodeURIComponent(
    socket.path.slice(SCREEN_SOCKET_PREFIX.length).split('/')[0] ?? ''
  );
  const ticketId = socket.url.searchParams.get('ticket') ?? '';
  const ticket = TICKETS.get(ticketId);
  TICKETS.delete(ticketId);
  if (
    !ticket ||
    ticket.harnessId !== harnessId ||
    ticket.expiresAt < Date.now()
  ) {
    stopListening();
    end(socket, 'accessRevoked');
    return;
  }
  const computer = computerOfHarness(store, harnessId)?.computer;
  if (!computer?.poweredOn) {
    stopListening();
    end(socket, 'computerOff');
    return;
  }

  const screen = await screenFor(store, harnessId);
  if (!socket.isOpen) {
    stopListening();
    return;
  }
  const connection: Connection = {
    socket,
    buttons: 0,
    modifiers: new Set(),
    rfb: createRfbServer({
      name: agentName(store, harnessId),
      source: screen.desktop,
      send: (bytes) => socket.send(bytes),
      onKey: (keysym, down) => {
        if (MODIFIER_KEYSYMS.has(keysym)) {
          if (down) connection.modifiers.add(keysym);
          else connection.modifiers.delete(keysym);
          return;
        }
        if (
          down &&
          connection.modifiers.size === 0 &&
          screen.lease?.connection === connection
        ) {
          applyKey(screen.desktop, keysym);
        }
      },
      onPointer: (x, y, buttons) => {
        const pressed = (buttons & 1) !== 0 && (connection.buttons & 1) === 0;
        connection.buttons = buttons;
        if (screen.lease?.connection !== connection) return;
        screen.desktop.moveCursor(x, y);
        if (pressed) screen.desktop.click(x, y);
      },
      onCutText: (text) => {
        if (screen.lease?.connection === connection) {
          screen.desktop.type(text.replace(/\s+/g, ' '), true);
        }
      },
      onProtocolError: () => end(socket, 'error'),
    }),
  };
  screen.connections.add(connection);

  deliver = (data) => {
    if (typeof data === 'string') {
      control(screen, store, connection, data);
      return;
    }
    const bytes = toBytes(data);
    if (bytes) connection.rfb.receive(bytes);
  };

  socket.onClose(() => {
    stopListening();
    connection.rfb.close();
    screen.connections.delete(connection);
    if (screen.lease?.connection === connection) {
      // A drive ends with its socket, as a hand-back with no note.
      screen.lease = null;
      screen.last = Date.now();
    }
    if (screen.connections.size === 0) pause(screen);
    else sendState(screen, store);
  });

  sendState(screen, store);
  connection.rfb.start();
  for (const data of early.splice(0)) deliver(data);
  run(screen);
}

/** Forgets every open screen and ticket (tests, a demo reset). */
export function resetScreens(): void {
  for (const pending of SCREENS.values()) {
    pending.then(
      (screen) => {
        pause(screen);
        publishDesktop(screen.harnessId, undefined);
      },
      () => undefined
    );
  }
  SCREENS.clear();
  TICKETS.clear();
}

domainRoutes('agent-harness', (r) => {
  r.post('/computers/:harnessId/screen/tickets', (ctx) => {
    const harnessId = ctx.params.harnessId!;
    const harness = harnessOf(ctx.store, harnessId);
    if (!harness || harness.access === 'none' || !harness.computer_id) {
      return status(404, { code: 'not_found' });
    }
    const ticket = ctx.ids.fresh();
    TICKETS.set(ticket, { harnessId, expiresAt: Date.now() + TICKET_TTL_MS });
    return {
      ticket,
      url: `/computers/${encodeURIComponent(harnessId)}/screen/ws`,
      expiresAt: new Date(ctx.now().getTime() + TICKET_TTL_MS).toISOString(),
    };
  });
  // A computer's Claude runs on Macro credits.
  r.get('/harnesses/:id/claude-mode', () => ({ mode: 'macro_credits' }));
});

registerSocket(SCREEN_SOCKET_PREFIX, (socket) => {
  serveScreenSocket(socket, getDemoStore()).catch((error: unknown) => {
    console.error('[demo] agent screen failed', error);
    if (socket.isOpen) end(socket, 'error');
  });
});
