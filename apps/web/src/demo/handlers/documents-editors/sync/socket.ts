/**
 * The sync service's document socket,
 * `wss://demo.invalid/sync/document/{id}/connect?token=…`: Bebop `FromPeer` /
 * `FromRemote` messages in `[isFinal][chunk]` frames, text `ping`/`pong`
 * heartbeats. Implements what `services/sync-service` does per message:
 * updates are saved, acked to the sender and relayed to every other socket;
 * `RequestSince` echoes the exact version-vector bytes it was asked with.
 */
import {
  FromPeer,
  FromRemote,
} from '@macro-inc/collaboration/sync-service/generated/schema';
import {
  intoFrames,
  Reassembler,
} from '@macro-inc/collaboration/websocket/platform/framing/frames';
import { VersionVector } from 'loro-crdt';
import {
  type DemoSocketSide,
  registerSocket,
  type SocketData,
} from '../../../runtime/realtime';
import { detach } from '../../../runtime/timing';
import { getDemoStore } from '../../../store/current';
import { onRoomConnected } from '../presence';
import { openRoom, type RoomConnection, type SyncRoom } from './rooms';

const PATH = '/sync/document/';

function documentIdOf(socket: DemoSocketSide): string | undefined {
  const match = /^\/sync\/document\/([^/]+)\/connect/.exec(socket.path);
  return match?.[1] ? decodeURIComponent(match[1]) : undefined;
}

function tokenUser(socket: DemoSocketSide): string | undefined {
  const token = socket.url.searchParams.get('token');
  const payload = token?.split('.')[1];
  if (!payload) return undefined;
  try {
    const claims = JSON.parse(
      atob(payload.replace(/-/g, '+').replace(/_/g, '/'))
    ) as { user_id?: string };
    return claims.user_id;
  } catch {
    return undefined;
  }
}

async function toBytes(data: SocketData): Promise<Uint8Array | undefined> {
  if (typeof data === 'string') return undefined;
  if (data instanceof ArrayBuffer) return new Uint8Array(data.slice(0));
  if (ArrayBuffer.isView(data)) {
    return new Uint8Array(
      data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength)
    );
  }
  return new Uint8Array(await data.arrayBuffer());
}

function connectionFor(socket: DemoSocketSide): RoomConnection & {
  send(message: FromRemote): void;
} {
  const send = (message: FromRemote) => {
    if (!socket.isOpen) return;
    // `encode` returns a view of a shared buffer: frames copy it at once.
    for (const frame of intoFrames(FromRemote.encode(message))) {
      socket.send(frame);
    }
  };
  return {
    send,
    sendInitialSync: (snapshot, awareness) =>
      send(FromRemote.fromRemoteInitialSync({ snapshot, awareness })),
    sendUpdate: (update) => send(FromRemote.fromRemoteUpdate({ update })),
    sendAwareness: (awareness) =>
      send(FromRemote.fromRemoteAwareness({ awareness })),
  };
}

function handleMessage(
  room: SyncRoom,
  connection: ReturnType<typeof connectionFor>,
  message: FromPeer,
  userId: string | undefined
): void {
  if (message.isPeerUpdate() || message.isPeerCommentUpdate()) {
    const updates = message.value.updates.map((update) => update.slice());
    if (!room.applyUpdates(updates, userId)) return;
    connection.send(FromRemote.fromRemoteUpdateAck({ id: message.value.id }));
    room.broadcastUpdates(connection, updates);
    return;
  }
  if (message.isPeerRequestSince()) {
    const vv = message.value.vv.slice();
    let update: Uint8Array;
    try {
      update = room.doc.export({ mode: 'update', from: VersionVector.decode(vv) });
    } catch {
      update = room.doc.export({ mode: 'update' });
    }
    connection.send(FromRemote.fromRemoteUpdateSince({ update, vv }));
    return;
  }
  if (message.isPeerRequestSnapshot()) {
    connection.send(
      FromRemote.fromRemoteSnapshot({ snapshot: room.snapshot() })
    );
    return;
  }
  if (message.isPeerAwareness()) {
    try {
      room.awareness.apply(message.value.awareness.slice());
    } catch {
      return;
    }
    room.broadcastAwareness(connection);
    return;
  }
  if (message.isPeerRegisterId() && userId) {
    room.registerPeer(message.value.peerid, userId);
  }
}

async function serve(socket: DemoSocketSide): Promise<void> {
  const documentId = documentIdOf(socket);
  if (!documentId) {
    socket.close(4404, 'unknown document');
    return;
  }
  const store = getDemoStore();
  const userId = tokenUser(socket) ?? store.session.userId ?? undefined;
  const connection = connectionFor(socket);
  const reassembler = new Reassembler();
  // Frames that arrive while the room loads wait their turn.
  const queue: SocketData[] = [];
  let room: SyncRoom | undefined;

  const process = async (data: SocketData) => {
    if (data === 'ping') {
      socket.send('pong');
      return;
    }
    const bytes = await toBytes(data);
    if (!bytes || !room) return;
    const whole = reassembler.push(bytes);
    if (!whole) return;
    let message: FromPeer;
    try {
      message = FromPeer.decode(whole);
    } catch (error) {
      console.warn('[demo] sync: undecodable frame', error);
      return;
    }
    handleMessage(room, connection, message, userId);
  };

  let chain = Promise.resolve();
  socket.onMessage((data) => {
    if (data === 'ping') {
      socket.send('pong');
      return;
    }
    if (!room) {
      queue.push(data);
      return;
    }
    chain = chain.then(() => process(data)).catch(() => undefined);
  });

  room = await openRoom(documentId, store);
  const active = room;
  active.connections.add(connection);
  socket.onClose(() => {
    active.connections.delete(connection);
    active.waiting.delete(connection);
  });
  for (const data of queue.splice(0)) {
    chain = chain.then(() => process(data)).catch(() => undefined);
  }

  if (active.initialized) {
    connection.sendInitialSync(active.snapshot(), active.awareness.encodeAll());
  } else {
    active.waiting.add(connection);
  }
  onRoomConnected(documentId, active);
}

registerSocket(PATH, (socket) => {
  detach(serve(socket), 'sync socket');
});
