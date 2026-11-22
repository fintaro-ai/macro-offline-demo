import { statusError } from '@core/util/safeFetch';
import { cleanup, render, waitFor } from '@solidjs/testing-library';
import { QueryClientProvider } from '@tanstack/solid-query';
import { createEffect } from 'solid-js';
import { afterEach, expect, it, vi } from 'vitest';
import type { PreviewItem } from '../types';

const fetchPreviewBatch = vi.hoisted(() => vi.fn());

vi.mock('@core/constant/featureFlags', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@core/constant/featureFlags')>()),
  LOCAL_ONLY: false,
}));
vi.mock('../../client', async () => {
  const { QueryClient } = await import('@tanstack/solid-query');
  return {
    queryClient: new QueryClient({
      defaultOptions: { queries: { retry: 1, retryDelay: 0 } },
    }),
  };
});
vi.mock('../fetchers', () => ({
  defaultNameTransform: (value: unknown) => value,
  fetchMessageContext: vi.fn(),
  fetchRestPreviewBatch: (...args: unknown[]) => fetchPreviewBatch(...args),
}));
vi.mock('../graphql', () => ({
  canWriteGraphqlPreviewCache: () => false,
  createGraphqlItemPreviewQuery: () => ({
    data: () => undefined,
    shouldFallback: () => true,
    refetch: vi.fn(),
  }),
  getGraphqlItemPreview: async () => undefined,
  isGraphqlPreviewItem: () => false,
  setGraphqlPreviewFileType: vi.fn(),
  setGraphqlPreviewName: vi.fn(),
  setGraphqlPreviewOnCreate: vi.fn(),
}));

const { queryClient } = await import('../../client');
const { previewKeys } = await import('../keys');
const { useItemPreview } = await import('../preview');

const ID = '019a0000-0000-7000-8000-000000000021';
const named: PreviewItem = {
  id: ID,
  type: 'call',
  loading: false,
  access: 'access',
  rawName: 'Standup',
  name: 'Standup',
};

function failWith(status: number) {
  fetchPreviewBatch.mockImplementation(async () => ({
    previews: new Map(),
    failed: new Map([[ID, [statusError(status)]]]),
  }));
}

function mountPreview() {
  const seen: PreviewItem[] = [];
  render(() => {
    const Probe = () => {
      const [item] = useItemPreview(() => ({ id: ID, type: 'call' }));
      createEffect(() => seen.push(item()));
      return null;
    };
    return (
      <QueryClientProvider client={queryClient}>
        <Probe />
      </QueryClientProvider>
    );
  });
  return seen;
}

afterEach(() => {
  cleanup();
  queryClient.clear();
  fetchPreviewBatch.mockReset();
});

it.each([
  [401, 'no_access'],
  [403, 'no_access'],
  [400, 'failed'],
  [429, 'failed'],
  [500, 'failed'],
] as const)('ends a request answered %i as %s', async (status, access) => {
  failWith(status);
  const seen = mountPreview();

  await waitFor(
    () =>
      expect(seen.at(-1)).toEqual({
        id: ID,
        type: 'call',
        loading: false,
        access,
      }),
    { timeout: 3000 }
  );
  // The state is the view's own: the cache keeps no answer and no name.
  expect(
    queryClient.getQueryData(previewKeys.item(ID).queryKey)
  ).toBeUndefined();
});

it('shows the failure until a retry answers, then the item', async () => {
  failWith(500);
  const seen = mountPreview();
  await waitFor(() => expect(seen.at(-1)).toMatchObject({ access: 'failed' }), {
    timeout: 3000,
  });

  const before = seen.length;
  fetchPreviewBatch.mockImplementation(async () => ({
    previews: new Map([[ID, named]]),
    failed: new Map(),
  }));
  await queryClient.refetchQueries({ queryKey: previewKeys.item(ID).queryKey });

  await waitFor(() => expect(seen.at(-1)).toMatchObject({ name: 'Standup' }));
  expect(seen.slice(before).some((item) => item.loading)).toBe(false);
});

it('keeps an answer it has when a refresh fails', async () => {
  fetchPreviewBatch.mockImplementation(async () => ({
    previews: new Map([[ID, named]]),
    failed: new Map(),
  }));
  const seen = mountPreview();
  await waitFor(() => expect(seen.at(-1)).toMatchObject({ name: 'Standup' }));

  failWith(500);
  await queryClient.refetchQueries({ queryKey: previewKeys.item(ID).queryKey });

  expect(seen.at(-1)).toMatchObject({ access: 'access', name: 'Standup' });
});
