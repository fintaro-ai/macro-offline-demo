import { ThrownResultError } from '@core/util/result';
import { UrlRefusedError } from '@macro-inc/collaboration/websocket';

/**
 * Answers of a token endpoint that a retry does not change. A 401 counts: it
 * only surfaces after the session was refreshed or definitively rejected,
 * while a failed refresh surfaces as the failure it was.
 */
const REFUSALS = new Set(['UNAUTHORIZED', 'FORBIDDEN', 'NOT_FOUND', 'GONE']);

/** Ends automatic reconnects if a token request was refused. */
export function throwIfRefused(errors: readonly { code: string }[]): void {
  if (errors.some((error) => REFUSALS.has(error.code))) {
    throw new UrlRefusedError('Sync authorization refused');
  }
}

/** {@link throwIfRefused} for a token source that throws. */
export function stopWhenRefused(
  getToken: () => Promise<string>
): () => Promise<string> {
  return async () => {
    try {
      return await getToken();
    } catch (error) {
      if (error instanceof ThrownResultError) throwIfRefused(error.errors);
      throw error;
    }
  };
}
