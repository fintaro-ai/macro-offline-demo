import { parseBackendCspOrigins } from '@core/security/connect-media-csp';
import { storageServiceClient } from '@service-storage/client';

/**
 * The storage and call-server origins the backend names for the web app's
 * `connect-src` and `media-src` (`GET /csp/origins`). Public, so it works
 * before sign-in. Retried by the client; throws when it still fails.
 */
export async function fetchCspOrigins(signal?: AbortSignal) {
  const result = await storageServiceClient.getCspOrigins(signal);
  if (result.isErr()) {
    throw new Error(
      `CSP origins request failed: ${result.error.map((error) => error.code).join(',')}`
    );
  }
  return parseBackendCspOrigins(result.value);
}
