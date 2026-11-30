import { storageServiceClient } from '@service-storage/client';
import { queryOptions, useQuery } from '@tanstack/solid-query';

/**
 * The star count, asked of the backend (`GET /github/stars`) so the page never
 * connects to GitHub's API. Throws on a failed or malformed answer.
 */
export async function fetchGithubStars(signal?: AbortSignal): Promise<number> {
  const result = await storageServiceClient.getGithubStars(signal);
  if (result.isErr()) throw new Error('Unable to load GitHub stars');
  const { stars } = result.value;
  if (!Number.isSafeInteger(stars) || stars < 0)
    throw new Error('Invalid GitHub star count');
  return stars;
}

const githubStarsQueryOptions = queryOptions({
  queryKey: ['public', 'github', 'macro-inc/macro', 'stars'],
  queryFn: ({ signal }) => fetchGithubStars(signal),
  staleTime: 60 * 60 * 1000,
  gcTime: 24 * 60 * 60 * 1000,
  retry: 1,
  throwOnError: false,
});

/** Shared across onboarding mounts; this public request needs no sign-in. */
export function useGithubStarsQuery() {
  return useQuery(() => githubStarsQueryOptions);
}
