/**
 * Response helpers for demo handlers. A handler may also return a plain value
 * (sent as JSON 200) or nothing (204). Every call builds a fresh `Response`:
 * the app clones and shares responses (request coalescing), so one must never
 * be reused.
 */

const JSON_HEADERS = { 'content-type': 'application/json' };

const NULL_BODY_STATUSES = new Set([101, 103, 204, 205, 304]);

export function json(
  body: unknown,
  status = 200,
  headers?: Record<string, string>
): Response {
  if (NULL_BODY_STATUSES.has(status)) return new Response(null, { status });
  return new Response(JSON.stringify(body ?? null), {
    status,
    headers: { ...JSON_HEADERS, ...headers },
  });
}

export function noContent(): Response {
  return new Response(null, { status: 204 });
}

/** A bare status, with a JSON body for statuses that carry one. */
export function status(code: number, body: unknown = {}): Response {
  return json(body, code);
}

export function text(
  body: string,
  statusCode = 200,
  contentType = 'text/plain; charset=utf-8'
): Response {
  return new Response(body, {
    status: statusCode,
    headers: { 'content-type': contentType },
  });
}

export function bytes(
  body: BlobPart,
  contentType: string,
  statusCode = 200
): Response {
  return new Response(new Blob([body], { type: contentType }), {
    status: statusCode,
    headers: { 'content-type': contentType },
  });
}

/**
 * A redirect, for endpoints the app navigates to (`location.href = …`):
 * the demo follows it in the page when it leads back into the app, so
 * answer with `redirect(demoAppUrl('/login?token=…'))`.
 */
export function redirect(location: string, statusCode = 302): Response {
  return new Response(null, { status: statusCode, headers: { location } });
}

/** One named server-sent event; plain values in `sse` are sent as `data:`. */
export class SseEvent {
  constructor(
    readonly event: string,
    readonly data: unknown,
    readonly id?: string
  ) {}
}

export function sseEvent(event: string, data: unknown, id?: string): SseEvent {
  return new SseEvent(event, data, id);
}

function formatSse(item: unknown): string {
  if (item instanceof SseEvent) {
    const id = item.id ? `id: ${item.id}\n` : '';
    const data =
      typeof item.data === 'string' ? item.data : JSON.stringify(item.data);
    return `${id}event: ${item.event}\n${prefixLines('data: ', data)}\n\n`;
  }
  const data = typeof item === 'string' ? item : JSON.stringify(item);
  return `${prefixLines('data: ', data)}\n\n`;
}

function prefixLines(prefix: string, value: string): string {
  return value
    .split('\n')
    .map((line) => `${prefix}${line}`)
    .join('\n');
}

type Source<T> = AsyncIterable<T> | Iterable<T>;

function streamOf<T>(
  source: Source<T>,
  format: (item: T) => string
): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  const iterator =
    Symbol.asyncIterator in source
      ? source[Symbol.asyncIterator]()
      : toAsyncIterator(source);

  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      const next = await iterator.next();
      if (next.done) {
        controller.close();
        return;
      }
      controller.enqueue(encoder.encode(format(next.value)));
    },
    async cancel() {
      await iterator.return?.();
    },
  });
}

async function* toAsyncIterator<T>(source: Iterable<T>): AsyncGenerator<T> {
  yield* source;
}

/** `text/event-stream` from strings, objects (JSON) or `sseEvent(...)`. */
export function sse(source: Source<unknown>): Response {
  return new Response(streamOf(source, formatSse), {
    status: 200,
    headers: {
      'content-type': 'text/event-stream',
      'cache-control': 'no-cache',
    },
  });
}

/** Newline-delimited JSON, one object per line. */
export function ndjson(source: Source<unknown>): Response {
  return new Response(
    streamOf(source, (item) => `${JSON.stringify(item)}\n`),
    { status: 200, headers: { 'content-type': 'application/x-ndjson' } }
  );
}

/** Turns a handler's return value into a Response. */
export function toResponse(result: unknown): Response {
  if (result instanceof Response) return result;
  if (result === undefined) return noContent();
  return json(result);
}
