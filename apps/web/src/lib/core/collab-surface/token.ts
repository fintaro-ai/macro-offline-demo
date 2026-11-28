import { isTokenExpired } from '@core/signal/token';
import { storageServiceClient } from '@service-storage/client';
import { throwIfRefused } from '@service-sync/source/refusal';

type Token = string;

/**
 * Cache of sync-service connection tokens per surface id. Mirrors the block
 * permission-token store (`@core/signal/token`): tokens are reused until 60s
 * before expiry, then re-minted.
 */
const surfaceTokenCache = new Map<string, Token>();

/**
 * A valid sync-service connection token for the surface, from cache or freshly
 * minted via `POST /collab_surfaces/{id}/token`. Undefined when minting fails
 * (no access, deleted surface, network error).
 */
export async function getCollabSurfaceToken(
  surfaceId: string
): Promise<string | undefined> {
  const cached = surfaceTokenCache.get(surfaceId);
  if (cached && !isTokenExpired(cached)) {
    return cached;
  }

  const response = await storageServiceClient.collabSurfaces.createToken({
    id: surfaceId,
  });
  if (response.isErr()) {
    console.error('failed to mint collab surface token', response.error);
    return undefined;
  }

  surfaceTokenCache.set(surfaceId, response.value.token);
  return response.value.token;
}

/**
 * A new token for reconnecting to the surface. The cached one is not reused,
 * because the service may have stopped accepting it. Throws `UrlRefusedError`
 * when refused.
 */
export async function refreshCollabSurfaceToken(
  surfaceId: string
): Promise<string | undefined> {
  surfaceTokenCache.delete(surfaceId);
  const response = await storageServiceClient.collabSurfaces.createToken({
    id: surfaceId,
  });
  if (response.isErr()) {
    console.error('failed to refresh collab surface token', response.error);
    throwIfRefused(response.error);
    return undefined;
  }

  surfaceTokenCache.set(surfaceId, response.value.token);
  return response.value.token;
}
