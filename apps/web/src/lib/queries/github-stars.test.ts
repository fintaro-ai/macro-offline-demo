import { err, ok } from 'neverthrow';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const getGithubStars = vi.hoisted(() => vi.fn());
vi.mock('@service-storage/client', () => ({
  storageServiceClient: { getGithubStars },
}));

import { fetchGithubStars } from './github-stars';

describe('fetchGithubStars', () => {
  beforeEach(() => getGithubStars.mockReset());

  it('reads the count from the backend, never from GitHub', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    getGithubStars.mockResolvedValue(ok({ stars: 1234 }));
    await expect(fetchGithubStars()).resolves.toBe(1234);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('throws when the backend fails or answers nonsense', async () => {
    getGithubStars.mockResolvedValue(err([{ code: 'HTTP_ERROR' }]));
    await expect(fetchGithubStars()).rejects.toThrow();
    for (const stars of [-1, 1.5, Number.NaN]) {
      getGithubStars.mockResolvedValue(ok({ stars }));
      await expect(fetchGithubStars()).rejects.toThrow();
    }
  });
});
