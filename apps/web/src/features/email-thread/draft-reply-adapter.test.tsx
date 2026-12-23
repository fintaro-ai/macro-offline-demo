import { queryClient } from '@queries/client';
import { fireEvent, render, screen, waitFor } from '@solidjs/testing-library';
import { QueryClientProvider } from '@tanstack/solid-query';
import { err, ok } from 'neverthrow';
import { createSignal } from 'solid-js';
import { beforeEach, expect, it, vi } from 'vitest';
import { createDraftReplyAdapter } from './draft-reply-adapter';

const mocks = vi.hoisted(() => ({
  enabled: true,
  request: vi.fn(),
  alert: vi.fn(),
}));
vi.mock('@app/lib/analytics/posthog', () => ({
  useFeatureFlag: () => () => ({ enabled: mocks.enabled }),
}));
vi.mock('@core/context/user', () => ({ useUserId: () => () => 'user' }));
vi.mock('@core/component/Toast/Toast', () => ({
  toast: { alert: mocks.alert },
}));
vi.mock('@core/util/fetchWithToken', () => ({
  fetchWithToken: mocks.request,
}));
vi.mock('@queries/client', async () => {
  const { QueryClient } = await import('@tanstack/solid-query');
  return {
    queryClient: new QueryClient({
      defaultOptions: { queries: { retry: false } },
    }),
  };
});

const refresh = vi.fn(async () => {});
let adapter: ReturnType<typeof createDraftReplyAdapter>;

/** Answers the origins read with `written`, and each POST with `reply`. */
function answer(written: string[], reply: () => unknown) {
  mocks.request.mockImplementation(async (_url: string, init?: RequestInit) =>
    init?.method === 'POST'
      ? reply()
      : ok({ origins: written.map((draft_id) => ({ draft_id })) })
  );
}

const posts = () =>
  mocks.request.mock.calls
    .filter(([, init]) => init?.method === 'POST')
    .map(([url, init]) => [url, JSON.parse(init.body)]);

function mount(threadId = () => 'thread', owned = true) {
  const Host = () => {
    adapter = createDraftReplyAdapter({
      threadId,
      owned: () => owned,
      refresh,
    });
    return (
      <>
        {adapter.renderOrigin(
          'draft',
          { onRewrite: () => mocks.alert('rewrite') },
          <span>Session draft</span>
        )}
      </>
    );
  };
  return render(() => (
    <QueryClientProvider client={queryClient}>
      <Host />
    </QueryClientProvider>
  ));
}

beforeEach(() => {
  queryClient.clear();
  mocks.enabled = true;
  mocks.request.mockReset();
  mocks.alert.mockReset();
  refresh.mockClear();
});

it('saves a reply draft, reads the thread again and keeps the draft', async () => {
  answer([], () => ok({ outcome: 'created', draft_id: 'new' }));
  mount();
  const { capability } = adapter;
  capability.draft();
  capability.submit('say yes');
  expect(capability.state()).toEqual({
    phase: 'writing',
    instruction: 'say yes',
  });
  await waitFor(() => expect(capability.saved()).toEqual(['new']));
  expect(capability.state()).toEqual({ phase: 'closed' });
  expect(refresh).toHaveBeenCalledOnce();
  expect(posts()).toEqual([
    [
      expect.stringMatching(/\/email\/threads\/thread\/draft-reply$/),
      { instruction: 'say yes' },
    ],
  ]);
});

it('says when the thread already has a draft, and keeps the instruction of a failed one', async () => {
  answer([], () => ok({ outcome: 'existing', draft_id: 'draft' }));
  mount();
  adapter.capability.submit('');
  await waitFor(() =>
    expect(mocks.alert).toHaveBeenCalledWith('This thread already has a draft')
  );
  answer([], () => err([{ code: 'SERVER_ERROR', message: 'failed' }]));
  adapter.capability.submit('shorter');
  await waitFor(() =>
    expect(adapter.capability.state()).toEqual({
      phase: 'error',
      instruction: 'shorter',
    })
  );
});

it('returns a rewrite as text only, and nothing once another thread is shown', async () => {
  const [threadId, setThreadId] = createSignal('thread');
  answer([], () => ok({ outcome: 'rewritten', text: 'New text' }));
  mount(threadId);
  expect(await adapter.capability.rewrite('shorter', 'Old text')).toBe(
    'New text'
  );
  expect(refresh).not.toHaveBeenCalled();
  expect(posts()[0]?.[1]).toEqual({
    instruction: 'shorter',
    current_draft: 'Old text',
  });

  const late = adapter.capability.rewrite('shorter', 'Old text');
  setThreadId('other');
  expect(await late).toBeUndefined();

  // A service that ignores the rewrite must not replace the text.
  answer([], () => ok({ outcome: 'existing', draft_id: 'draft' }));
  expect(await adapter.capability.rewrite('', 'Old text')).toBeUndefined();
});

it('draws its footer under its own drafts and the host’s under any other', async () => {
  answer(['draft'], () => undefined);
  const own = mount();
  fireEvent.click(await screen.findByText('Rewrite'));
  expect(screen.queryByText('Session draft')).toBeNull();
  expect(mocks.alert).toHaveBeenCalledWith('rewrite');
  own.unmount();

  queryClient.clear();
  answer(['someone-else'], () => undefined);
  mount();
  expect(screen.getByText('Session draft')).toBeDefined();
});

it('keeps its footer when reading the origins again fails', async () => {
  answer(['draft'], () => undefined);
  mount();
  await screen.findByText('Rewrite');

  mocks.request.mockResolvedValue(
    err([{ code: 'SERVER_ERROR', message: 'failed' }])
  );
  await queryClient.refetchQueries();
  // Observers are told in a later task.
  await new Promise((resolve) => setTimeout(resolve, 20));

  expect(screen.getByText('Rewrite')).toBeDefined();
  expect(screen.queryByText('Session draft')).toBeNull();
  // The failed read is not asked again by the footer itself.
  expect(mocks.request).toHaveBeenCalledTimes(2);
});

it('does nothing with the flag off or in a thread that is not one’s own', () => {
  mocks.enabled = false;
  mount();
  expect(adapter.capability.available()).toBe(false);
  adapter.capability.submit('');
  mocks.enabled = true;
  mount(() => 'thread', false);
  expect(adapter.capability.available()).toBe(false);
  adapter.capability.submit('');
  expect(mocks.request).not.toHaveBeenCalled();
});
