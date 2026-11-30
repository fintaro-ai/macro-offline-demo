import { openDemoSockets, registerSocket } from '../realtime';

const GATEWAY_PATH = '/connection-gateway';
const STORAGE_PATH = '/websocket-service';

/** A connection-gateway frame as the app reads it: `{ type, data }`. */
export type GatewayFrame = { type: string; data: unknown };

// The gateway heartbeat is the text `ping` every second; three missed
// `pong`s make the client reconnect. Client frames (presence, typing) need
// no answer.
registerSocket(GATEWAY_PATH, (socket) => {
  socket.onMessage((data) => {
    if (data === 'ping') {
      socket.send('pong');
      return;
    }
    if (typeof data !== 'string' || !CLIENT_FRAME_LISTENERS.size) return;
    let frame: unknown;
    try {
      frame = JSON.parse(data);
    } catch {
      return;
    }
    const reply = (answer: GatewayFrame) => socket.send(JSON.stringify(answer));
    for (const listener of CLIENT_FRAME_LISTENERS) {
      try {
        listener(frame, reply);
      } catch (error) {
        console.error('[demo] gateway frame listener failed', error);
      }
    }
  });
});

/** A frame the app sent on the gateway (`track_entity`, …) and a way to answer that socket. */
export type GatewayClientFrameListener = (
  frame: unknown,
  reply: (frame: GatewayFrame) => void
) => void;

const CLIENT_FRAME_LISTENERS = new Set<GatewayClientFrameListener>();

/**
 * Listens to the JSON frames the app sends on the connection gateway
 * (presence `track_entity`, …). Returns the unsubscribe function.
 */
export function onGatewayClientFrame(
  listener: GatewayClientFrameListener
): () => void {
  CLIENT_FRAME_LISTENERS.add(listener);
  return () => CLIENT_FRAME_LISTENERS.delete(listener);
}

// The storage socket pings with `{"action":"wsping"}` and expects `pong`.
registerSocket(STORAGE_PATH, (socket) => {
  socket.onMessage((data) => {
    if (typeof data !== 'string') return;
    if (data.includes('"wsping"')) socket.send('pong');
  });
});

/**
 * Sends a frame to every open connection-gateway socket, as the server
 * would (`system_status`, `user_picture_changed`, domain frames). Returns
 * how many sockets received it.
 */
export function emitGateway(frame: GatewayFrame): number {
  const sockets = openDemoSockets(GATEWAY_PATH);
  for (const socket of sockets) socket.send(JSON.stringify(frame));
  return sockets.length;
}
