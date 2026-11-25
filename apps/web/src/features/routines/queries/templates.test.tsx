import { ThrownResultError } from '@core/util/result';
import { statusError } from '@core/util/safeFetch';
import { cleanup, render, waitFor } from '@solidjs/testing-library';
import { QueryClient, QueryClientProvider } from '@tanstack/solid-query';
import { createEffect } from 'solid-js';
import { afterEach, expect, it, vi } from 'vitest';

const getItemPreview = vi.hoisted(() => vi.fn());
vi.mock('@queries/preview', () => ({
  getItemPreview,
  isAccessiblePreviewItem: (item: { access?: string }) =>
    item.access === 'access',
}));
vi.mock('@queries/client', () => ({ queryClient: {} }));
vi.mock('@service-scheduled-action/client', () => ({
  scheduledActionClient: {},
}));
vi.mock('./routines', () => ({ routineQueryOptions: vi.fn() }));
vi.mock('./schedules', () => ({ invalidateSchedules: vi.fn() }));
vi.mock('./routine-draft', () => ({ draftFromSchedule: vi.fn() }));

import { needsDecision, referenceState } from '../core/template';
import { useReferenceAccess } from './templates';

afterEach(cleanup);

it.each([
  [401, false, 'unavailable'],
  [403, false, 'unavailable'],
  [400, 'failed', 'failed'],
  [429, 'failed', 'failed'],
  [500, 'failed', 'failed'],
] as const)(
  'decides a reference whose check was answered %i',
  async (status, access, state) => {
    getItemPreview.mockRejectedValue(
      new ThrownResultError([statusError(status)])
    );
    let seen: unknown;
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const Probe = () => {
      const result = useReferenceAccess(() => [
        { id: 'doc-1', blockName: 'md' },
      ]);
      createEffect(() => {
        seen = result().get('doc-1');
      });
      return null;
    };
    render(() => (
      <QueryClientProvider client={client}>
        <Probe />
      </QueryClientProvider>
    ));

    await waitFor(() => expect(seen).toBe(access));
    const shown = referenceState(
      {
        kind: 'item',
        id: 'doc-1',
        block_name: 'md',
        label: 'Plan',
        fill: 'keep',
      } as unknown as Parameters<typeof referenceState>[0],
      seen as never
    );
    expect(shown).toBe(state);
    expect(needsDecision(shown)).toBe(true);
  }
);
