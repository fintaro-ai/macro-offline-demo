/**
 * Errors a route throws to answer with a status. Every error body is
 * `{ error: string }` with German, user-facing text (the spec's
 * conventions); some carry extra fields (`fehler`, `vonHand`).
 */
import type { ContentfulStatusCode } from 'hono/utils/http-status';

export type ErrorBody = { error: string; [extra: string]: unknown };

export class HttpError extends Error {
  constructor(
    readonly status: ContentfulStatusCode,
    readonly body: ErrorBody
  ) {
    super(body.error);
  }
}

export function badRequest(error: string, extra: Record<string, unknown> = {}) {
  return new HttpError(400, { error, ...extra });
}

export function forbidden(error = 'Das ist für Sie nicht freigeschaltet.') {
  return new HttpError(403, { error });
}

export function notFound(error = 'Nicht gefunden') {
  return new HttpError(404, { error });
}

/** An external system without an adapter: the route answers 503. */
export class NotConnectedError extends HttpError {
  constructor(readonly system: string) {
    super(503, { error: `${system} ist nicht angebunden` });
  }
}

/** An adapter exists but this call is not built yet: 501. */
export class NotImplementedYetError extends HttpError {
  constructor(system: string, operation: string) {
    super(501, {
      error: `${system}: ${operation} ist noch nicht umgesetzt`,
    });
  }
}

/** An upstream system answered with an error or not at all: 502. */
export class UpstreamError extends HttpError {
  constructor(error: string) {
    super(502, { error });
  }
}
