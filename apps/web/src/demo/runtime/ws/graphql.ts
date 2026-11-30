import type { ExecutionResult } from 'graphql';
import type { DemoGraphqlRequest } from '../../graphql/executor';
import { type DemoSocketSide, registerSocket } from '../realtime';
import { detach } from '../timing';

const GRAPHQL_WS_PATH = '/dss/items/soup/graphql/ws';

type ClientMessage =
  | { type: 'connection_init'; payload?: unknown }
  | { type: 'ping'; payload?: unknown }
  | { type: 'pong'; payload?: unknown }
  | { type: 'subscribe'; id: string; payload: DemoGraphqlRequest }
  | { type: 'complete'; id: string };

function parse(data: unknown): ClientMessage | undefined {
  if (typeof data !== 'string') return undefined;
  try {
    const message: unknown = JSON.parse(data);
    if (typeof message === 'object' && message !== null && 'type' in message) {
      return message as ClientMessage;
    }
  } catch {
    // Malformed frames close the socket below.
  }
  return undefined;
}

function isStream(
  value: AsyncGenerator<ExecutionResult> | ExecutionResult
): value is AsyncGenerator<ExecutionResult> {
  return Symbol.asyncIterator in value;
}

/**
 * The graphql-transport-ws server for `/dss/items/soup/graphql/ws`:
 * connection_init → connection_ack, ping → pong, subscribe → next… complete
 * (or error), complete stops a subscription. Subscriptions run through the
 * executor's pub/sub, so `publish(field, payload)` reaches them.
 */
function serveGraphqlSocket(socket: DemoSocketSide): void {
  let acknowledged = false;
  const operations = new Map<
    string,
    AsyncGenerator<ExecutionResult> | undefined
  >();

  async function run(id: string, request: DemoGraphqlRequest): Promise<void> {
    const executor = await import('../../graphql/executor');
    const subscription = executor.isSubscriptionOperation(request);
    const result = subscription
      ? await executor.subscribeDemoGraphql(request)
      : await executor.executeDemoGraphql(request);

    if (!operations.has(id)) {
      if (isStream(result)) await result.return(undefined);
      return;
    }

    if (!isStream(result)) {
      if (subscription && result.errors?.length && !result.data) {
        socket.send({ id, type: 'error', payload: result.errors });
      } else {
        socket.send({ id, type: 'next', payload: result });
        socket.send({ id, type: 'complete' });
      }
      operations.delete(id);
      return;
    }

    operations.set(id, result);
    for await (const value of result) {
      if (!socket.isOpen || !operations.has(id)) break;
      socket.send({ id, type: 'next', payload: value });
    }
    if (operations.delete(id) && socket.isOpen) {
      socket.send({ id, type: 'complete' });
    }
  }

  socket.onMessage((data) => {
    const message = parse(data);
    if (!message) {
      socket.close(4400, 'Invalid message received');
      return;
    }

    if (message.type === 'connection_init') {
      if (acknowledged) {
        socket.close(4429, 'Too many initialisation requests');
        return;
      }
      acknowledged = true;
      socket.send({ type: 'connection_ack' });
      return;
    }
    if (message.type === 'ping') {
      socket.send({ type: 'pong' });
      return;
    }
    if (message.type === 'pong') return;

    if (message.type === 'subscribe') {
      if (!acknowledged) {
        socket.close(4401, 'Unauthorized');
        return;
      }
      if (operations.has(message.id)) {
        socket.close(4409, `Subscriber for ${message.id} already exists`);
        return;
      }
      operations.set(message.id, undefined);
      detach(
        run(message.id, message.payload),
        `graphql-ws ${message.payload.operationName ?? message.id}`
      );
      return;
    }

    if (message.type === 'complete') {
      const stream = operations.get(message.id);
      operations.delete(message.id);
      if (stream) detach(stream.return(undefined), 'graphql-ws complete');
    }
  });

  socket.onClose(() => {
    for (const stream of operations.values()) {
      if (stream) detach(stream.return(undefined), 'graphql-ws close');
    }
    operations.clear();
  });
}

registerSocket(GRAPHQL_WS_PATH, serveGraphqlSocket);
