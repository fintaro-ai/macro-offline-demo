import { fireEvent, render, screen, waitFor } from '@solidjs/testing-library';
import { QueryClient, QueryClientProvider } from '@tanstack/solid-query';
import { err, ok } from 'neverthrow';
import { beforeEach, expect, it, vi } from 'vitest';
import { AgentRequestActivity } from './agent-request';

const mocks = vi.hoisted(() => ({ request: vi.fn(), failure: vi.fn() }));
vi.mock('@core/util/fetchWithToken', () => ({
  fetchWithToken: mocks.request,
}));
vi.mock('@queries/auth/use-query-account', () => ({
  useQueryAccount: () => () => ({ userId: 'user', session: 'session' }),
}));
vi.mock('@queries/auth/account-scope', () => ({
  isCurrentQueryAccount: () => true,
}));
vi.mock('@core/mobile/isTouchDevice', () => ({ isTouchDevice: () => false }));
vi.mock('@core/component/UserIcon', () => ({ UserIcon: () => null }));
vi.mock('@core/user', () => ({
  getDisplayName: () => 'Agent',
  tryMacroId: (id: string) => id,
}));
vi.mock('@queries/messages/message-sender', () => ({
  getBotDisplayName: () => undefined,
}));
vi.mock('@core/component/Toast/Toast', () => ({
  toast: { failure: mocks.failure },
}));

const open = {
  status: 'open',
  expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  answeredBy: null,
  answeredAt: null,
  canAnswer: true,
};
const failed = (code: string) => err([{ code, message: 'failed' }]);

function mount() {
  const client = new QueryClient();
  return render(() => (
    <QueryClientProvider client={client}>
      <AgentRequestActivity
        eventId="event"
        request={{
          kind: 'approval',
          requestId: 'request',
          purpose: 'Send the invoice?',
          agentUserId: 'agent',
          expiresAt: open.expiresAt,
          addressedTo: ['user'],
          danger: 'payment',
          screenshot: null,
        }}
      />
    </QueryClientProvider>
  ));
}

beforeEach(() => {
  mocks.request.mockReset();
  mocks.failure.mockReset();
});

it('reads as unavailable when the first read fails', async () => {
  mocks.request.mockResolvedValue(failed('NOT_FOUND'));
  mount();
  expect(
    await screen.findByText('This request is no longer available')
  ).toBeDefined();
});

it('keeps the card it has when reading it again fails', async () => {
  mocks.request.mockResolvedValueOnce(ok(open));
  mount();
  const approve = await screen.findByRole('button', { name: 'Approve' });

  // Someone else settled it, and the read that follows does not land.
  mocks.request.mockResolvedValueOnce(failed('CONFLICT'));
  mocks.request.mockResolvedValue(failed('SERVER_ERROR'));
  fireEvent.click(approve);
  await waitFor(() => expect(mocks.request).toHaveBeenCalledTimes(3));
  // Observers are told in a later task.
  await new Promise((resolve) => setTimeout(resolve, 20));

  expect(screen.getByRole('button', { name: 'Approve' })).toBeDefined();
  expect(screen.queryByText('This request is no longer available')).toBeNull();
  expect(mocks.failure).toHaveBeenCalledWith(
    'This request was already answered or has expired.'
  );
});
