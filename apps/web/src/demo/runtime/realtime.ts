import { DEMO_HOST } from '../mode';
import { getDemoStore } from '../store/current';
import { normalizeIssuePath, recordDemoIssue } from './diagnostics';
import { handleDemoRequest } from './router';
import { detach } from './timing';

/** Data a socket carries in either direction. */
export type SocketData = string | ArrayBuffer | Blob | ArrayBufferView;

/**
 * The server end of one demo WebSocket, handed to the handler registered
 * for its path. `send` delivers to the app (objects as JSON text).
 */
export type DemoSocketSide = {
  readonly url: URL;
  readonly path: string;
  readonly protocols: readonly string[];
  readonly protocol: string;
  readonly isOpen: boolean;
  send(data: SocketData | Record<string, unknown> | unknown[]): void;
  close(code?: number, reason?: string): void;
  onMessage(listener: (data: SocketData) => void): () => void;
  onClose(
    listener: (event: { code: number; reason: string }) => void
  ): () => void;
};

export type DemoSocketHandler = (socket: DemoSocketSide) => void;

const HANDLERS: { prefix: string; handler: DemoSocketHandler }[] = [];
const OPEN_SOCKETS = new Set<DemoSocketSide>();

/**
 * Serves sockets whose URL path starts with `pathPrefix` on the demo host,
 * e.g. `/connection-gateway`. Sockets without a handler open and stay silent.
 */
export function registerSocket(
  pathPrefix: string,
  handler: DemoSocketHandler
): void {
  HANDLERS.push({ prefix: pathPrefix, handler });
  HANDLERS.sort((a, b) => b.prefix.length - a.prefix.length);
}

/** Open demo sockets under a path prefix, for broadcasting frames. */
export function openDemoSockets(pathPrefix: string): DemoSocketSide[] {
  return [...OPEN_SOCKETS].filter(
    (socket) => socket.isOpen && socket.path.startsWith(pathPrefix)
  );
}

// Socket traffic runs as message-channel tasks: timers in a background tab
// are throttled to once a second, which would starve the 1 s heartbeats.
const TASK_CHANNEL = new MessageChannel();
const TASKS: (() => void)[] = [];
TASK_CHANNEL.port1.onmessage = () => {
  const task = TASKS.shift();
  try {
    task?.();
  } catch (error) {
    console.error('[demo] socket task failed', error);
  }
};

export function postTask(task: () => void): void {
  TASKS.push(task);
  TASK_CHANNEL.port2.postMessage(null);
}

function toProtocols(protocols?: string | string[]): string[] {
  if (protocols === undefined) return [];
  return Array.isArray(protocols) ? protocols : [protocols];
}

async function toBinary(
  data: SocketData,
  binaryType: BinaryType
): Promise<SocketData> {
  if (typeof data === 'string') return data;
  if (binaryType === 'arraybuffer') {
    if (data instanceof Blob) return data.arrayBuffer();
    if (ArrayBuffer.isView(data)) {
      return data.buffer.slice(
        data.byteOffset,
        data.byteOffset + data.byteLength
      ) as ArrayBuffer;
    }
    return data;
  }
  if (data instanceof Blob) return data;
  return new Blob([data as BlobPart]);
}

/**
 * The browser WebSocket API, answered in the page. CONNECTING becomes OPEN
 * on a later task, as on the network; handlers and `on*` properties fire
 * in that order for open, message, error and close.
 */
export class DemoWebSocket extends EventTarget {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;
  readonly CONNECTING = 0;
  readonly OPEN = 1;
  readonly CLOSING = 2;
  readonly CLOSED = 3;

  readonly url: string;
  readonly extensions = '';
  binaryType: BinaryType = 'blob';
  onopen: ((event: Event) => unknown) | null = null;
  onmessage: ((event: MessageEvent) => unknown) | null = null;
  onerror: ((event: Event) => unknown) | null = null;
  onclose: ((event: CloseEvent) => unknown) | null = null;

  #readyState = 0;
  #protocol = '';
  readonly #requested: string[];
  readonly #parsed: URL;
  readonly #toServer = new Set<(data: SocketData) => void>();
  readonly #closeListeners = new Set<
    (event: { code: number; reason: string }) => void
  >();
  readonly #server: DemoSocketSide;

  constructor(url: string | URL, protocols?: string | string[]) {
    super();
    this.#parsed = new URL(String(url), document.baseURI);
    this.url = this.#parsed.href;
    this.#requested = toProtocols(protocols);
    this.#server = this.#createServerSide();
    detach(this.#openWhenReady(), 'socket open');
  }

  // Domain socket handlers register while the demo loads: wait for it, so a
  // socket the app opens early still reaches its handler.
  async #openWhenReady(): Promise<void> {
    try {
      await getDemoStore().ready;
    } catch {
      // A demo that failed to load still opens the socket, which stays silent.
    }
    postTask(() => this.#open());
  }

  get readyState(): number {
    return this.#readyState;
  }

  get protocol(): string {
    return this.#protocol;
  }

  get bufferedAmount(): number {
    return 0;
  }

  send(data: SocketData): void {
    if (this.#readyState === DemoWebSocket.CONNECTING) {
      throw new DOMException(
        "Failed to execute 'send' on 'WebSocket': Still in CONNECTING state.",
        'InvalidStateError'
      );
    }
    if (this.#readyState !== DemoWebSocket.OPEN) return;
    postTask(() => {
      for (const listener of this.#toServer) listener(data);
    });
  }

  close(code = 1000, reason = ''): void {
    if (this.#readyState >= DemoWebSocket.CLOSING) return;
    this.#readyState = DemoWebSocket.CLOSING;
    postTask(() => this.#finish(code, reason));
  }

  #open(): void {
    if (this.#readyState !== DemoWebSocket.CONNECTING) return;
    this.#protocol = this.#requested[0] ?? '';
    this.#readyState = DemoWebSocket.OPEN;
    OPEN_SOCKETS.add(this.#server);

    const key = normalizeIssuePath(this.#parsed.pathname);
    if (this.#parsed.hostname !== DEMO_HOST) {
      recordDemoIssue('external', 'WS', `${this.#parsed.host}${key}`, this.url);
    } else {
      const entry = HANDLERS.find(({ prefix }) =>
        this.#parsed.pathname.startsWith(prefix)
      );
      if (entry) {
        try {
          entry.handler(this.#server);
        } catch (error) {
          console.error('[demo] socket handler failed', error);
        }
      } else {
        recordDemoIssue('socket', 'WS', key, this.url);
      }
    }
    this.#emit(new Event('open'));
  }

  #finish(code: number, reason: string): void {
    if (this.#readyState === DemoWebSocket.CLOSED) return;
    this.#readyState = DemoWebSocket.CLOSED;
    OPEN_SOCKETS.delete(this.#server);
    for (const listener of this.#closeListeners) listener({ code, reason });
    this.#emit(new CloseEvent('close', { code, reason, wasClean: true }));
  }

  #deliver(data: SocketData): void {
    postTask(() => {
      if (this.#readyState !== DemoWebSocket.OPEN) return;
      if (typeof data === 'string') {
        this.#emit(
          new MessageEvent('message', { data, origin: this.#parsed.origin })
        );
        return;
      }
      toBinary(data, this.binaryType).then(
        (converted) => {
          if (this.#readyState !== DemoWebSocket.OPEN) return;
          this.#emit(
            new MessageEvent('message', {
              data: converted,
              origin: this.#parsed.origin,
            })
          );
        },
        (error: unknown) => console.error('[demo] socket frame failed', error)
      );
    });
  }

  #emit(event: Event): void {
    try {
      if (event.type === 'open') this.onopen?.call(this, event);
      else if (event.type === 'error') this.onerror?.call(this, event);
      else if (event instanceof MessageEvent) this.onmessage?.call(this, event);
      else if (event instanceof CloseEvent) this.onclose?.call(this, event);
    } catch (error) {
      console.error('[demo] socket listener failed', error);
    }
    this.dispatchEvent(event);
  }

  #createServerSide(): DemoSocketSide {
    const socket = this;
    return {
      url: this.#parsed,
      path: this.#parsed.pathname,
      protocols: this.#requested,
      get protocol() {
        return socket.#protocol;
      },
      get isOpen() {
        return socket.#readyState === DemoWebSocket.OPEN;
      },
      send(data) {
        const frame =
          typeof data === 'string' ||
          data instanceof ArrayBuffer ||
          data instanceof Blob ||
          ArrayBuffer.isView(data)
            ? data
            : JSON.stringify(data);
        socket.#deliver(frame);
      },
      close(code = 1000, reason = '') {
        if (socket.#readyState >= DemoWebSocket.CLOSING) return;
        socket.#readyState = DemoWebSocket.CLOSING;
        postTask(() => socket.#finish(code, reason));
      },
      onMessage(listener) {
        socket.#toServer.add(listener);
        return () => socket.#toServer.delete(listener);
      },
      onClose(listener) {
        socket.#closeListeners.add(listener);
        return () => socket.#closeListeners.delete(listener);
      },
    };
  }
}

/**
 * The browser EventSource API over a demo route that answers with
 * `sse(...)`. The stream is parsed per the SSE format; the source does not
 * reconnect when it ends.
 */
export class DemoEventSource extends EventTarget {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSED = 2;
  readonly CONNECTING = 0;
  readonly OPEN = 1;
  readonly CLOSED = 2;

  readonly url: string;
  readonly withCredentials: boolean;
  onopen: ((event: Event) => unknown) | null = null;
  onmessage: ((event: MessageEvent) => unknown) | null = null;
  onerror: ((event: Event) => unknown) | null = null;

  #readyState = 0;
  readonly #abort = new AbortController();
  #reader: ReadableStreamDefaultReader<string> | undefined;

  constructor(url: string | URL, init?: EventSourceInit) {
    super();
    this.url = new URL(String(url), document.baseURI).href;
    this.withCredentials = init?.withCredentials ?? false;
    postTask(() => {
      this.#connect().catch((error: unknown) => {
        if (this.#abort.signal.aborted) return;
        console.error('[demo] event source failed', error);
        this.#fail();
      });
    });
  }

  get readyState(): number {
    return this.#readyState;
  }

  close(): void {
    this.#readyState = DemoEventSource.CLOSED;
    this.#abort.abort();
    // Stops the route's stream too: an endless `sse(...)` would run on.
    this.#reader?.cancel().catch(() => undefined);
  }

  async #connect(): Promise<void> {
    const response = await handleDemoRequest(
      new Request(this.url, {
        headers: { accept: 'text/event-stream' },
        signal: this.#abort.signal,
      })
    );
    if (this.#readyState === DemoEventSource.CLOSED) return;
    if (!response.ok || !response.body) {
      this.#fail();
      return;
    }

    this.#readyState = DemoEventSource.OPEN;
    this.#emit(new Event('open'));

    const reader = response.body
      .pipeThrough(new TextDecoderStream())
      .getReader();
    this.#reader = reader;
    let buffer = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done || this.#readyState === DemoEventSource.CLOSED) break;
      buffer += value;
      let boundary = buffer.indexOf('\n\n');
      while (boundary !== -1) {
        this.#dispatchBlock(buffer.slice(0, boundary));
        buffer = buffer.slice(boundary + 2);
        boundary = buffer.indexOf('\n\n');
      }
    }
    if (this.#readyState !== DemoEventSource.CLOSED) this.#fail();
  }

  #dispatchBlock(block: string): void {
    let type = 'message';
    let lastEventId = '';
    const data: string[] = [];
    for (const line of block.split('\n')) {
      const separator = line.indexOf(':');
      if (separator === 0) continue;
      const field = separator === -1 ? line : line.slice(0, separator);
      const value =
        separator === -1 ? '' : line.slice(separator + 1).replace(/^ /, '');
      if (field === 'event') type = value;
      else if (field === 'data') data.push(value);
      else if (field === 'id') lastEventId = value;
    }
    if (!data.length) return;
    this.#emit(
      new MessageEvent(type, {
        data: data.join('\n'),
        lastEventId,
        origin: new URL(this.url).origin,
      })
    );
  }

  #fail(): void {
    this.#readyState = DemoEventSource.CLOSED;
    this.#emit(new Event('error'));
  }

  #emit(event: Event): void {
    try {
      if (event.type === 'open') this.onopen?.call(this, event);
      else if (event.type === 'error') this.onerror?.call(this, event);
      else if (event.type === 'message' && event instanceof MessageEvent) {
        this.onmessage?.call(this, event);
      }
    } catch (error) {
      console.error('[demo] event source listener failed', error);
    }
    this.dispatchEvent(event);
  }
}
