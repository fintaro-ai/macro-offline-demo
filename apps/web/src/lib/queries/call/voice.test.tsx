import type { VoiceParticipantStatus } from '@service-storage/generated/schemas/voiceParticipantStatus';
import { cleanup, render } from '@solidjs/testing-library';
import { QueryClientProvider } from '@tanstack/solid-query';
import { err, type Ok, ok } from 'neverthrow';
import { batch, createSignal } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const transport = vi.hoisted(() => ({
  get: vi.fn(),
  add: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
}));
vi.mock('@queries/client', async () => {
  const { QueryClient } = await import('@tanstack/solid-query');
  return { queryClient: new QueryClient() };
});
vi.mock('@service-call/client', () => ({
  callServiceClient: {
    getVoiceParticipant: transport.get,
    addVoiceParticipant: transport.add,
    updateVoiceParticipant: transport.update,
    removeVoiceParticipant: transport.remove,
  },
}));
const [viewer, setViewer] = createSignal('test-human');
vi.mock('@core/context/user', () => ({ useUserId: () => viewer }));
vi.mock('@service-auth/fetch', () => ({ resetMacroApiToken: vi.fn() }));

import {
  currentQueryAccount,
  QueryAccountChangedError,
} from '../auth/account-scope';
import { authKeys } from '../auth/keys';
import { queryClient } from '../client';
import { callKeys } from './keys';
import {
  executeVoiceCommand,
  useVoiceParticipant,
  voiceQueryOptions,
} from './voice';

const STATUS: VoiceParticipantStatus = {
  generation: '00000000-0000-4000-8000-00000000b070',
  controlVersion: 3,
  status: 'listening',
  paused: false,
  muted: false,
  botIdentity: `bot|00000000-0000-4000-8000-00000000b070`,
  expiresAt: null,
  failure: null,
  providerAvailable: true,
};

beforeEach(() => {
  vi.clearAllMocks();
  setViewer('test-human');
  queryClient.clear();
  queryClient.setQueryData(authKeys.userInfo.queryKey, {
    id: 'test-human',
    authenticated: true,
  });
});

afterEach(() => {
  cleanup();
  queryClient.clear();
});

describe('call voice ownership and reconciliation', () => {
  it.each([
    {
      command: 'resume' as const,
      stale: { paused: true, muted: false },
      winner: { paused: true, muted: true },
    },
    {
      command: 'unmute' as const,
      stale: { paused: false, muted: true },
      winner: { paused: true, muted: true },
    },
  ])(
    'refreshes a conflicting $command snapshot without replaying it',
    async ({ command, stale, winner }) => {
      const account = currentQueryAccount();
      if (!account) throw new Error('Missing fixture account');
      const authoritative = {
        ...STATUS,
        ...winner,
        controlVersion: 4,
        status: 'paused' as const,
      };
      transport.get.mockResolvedValue(ok({ ...STATUS, ...stale }));
      transport.update.mockResolvedValue(
        err([{ code: 'CONFLICT', message: 'Synthetic stale version' }])
      );
      let control!: ReturnType<typeof useVoiceParticipant>;
      function Controls() {
        control = useVoiceParticipant(
          () => 'call-a',
          () => true
        );
        return <output>{control.status()?.controlVersion}</output>;
      }
      const view = render(() => (
        <QueryClientProvider client={queryClient}>
          <Controls />
        </QueryClientProvider>
      ));
      await view.findByText('3');
      transport.get.mockResolvedValue(ok(authoritative));
      control.execute(command);
      await view.findByText('4');
      expect(transport.update).toHaveBeenCalledExactlyOnceWith('call-a', {
        generation: STATUS.generation,
        expectedControlVersion: 3,
        paused: command === 'resume' ? false : stale.paused,
        muted: command === 'unmute' ? false : stale.muted,
      });
      expect(control.status()).toEqual(authoritative);
      expect(transport.get).toHaveBeenCalledTimes(2);
    }
  );

  it('re-adds only against the stopped generation the caller observed', async () => {
    const account = currentQueryAccount();
    if (!account) throw new Error('Missing fixture account');
    const next = {
      ...STATUS,
      generation: '00000000-0000-4000-8000-00000000b071',
      controlVersion: 5,
    };
    transport.add.mockResolvedValue(ok(next));
    await executeVoiceCommand({
      callId: 'call-a',
      account,
      command: 'add',
      current: { ...STATUS, status: 'stopped', controlVersion: 4 },
    });
    expect(transport.add).toHaveBeenCalledWith('call-a', {
      generation: STATUS.generation,
    });
    expect(
      queryClient.getQueryData(
        callKeys.voice('call-a', account.userId, account.session).queryKey
      )
    ).toEqual(next);
  });
  it.each(['account-and-call', 'generation'])(
    'does not project pending or late errors across replacement %s',
    async (replacement) => {
      const late = Promise.withResolvers<Ok<VoiceParticipantStatus, unknown>>();
      const requested = Promise.withResolvers<void>();
      transport.get.mockResolvedValue(ok(STATUS));
      transport.remove.mockImplementation(() => {
        requested.resolve();
        return late.promise;
      });
      const [callId, setCallId] = createSignal('call-a');
      let control!: ReturnType<typeof useVoiceParticipant>;
      function Controls() {
        control = useVoiceParticipant(callId, () => true);
        const label = () => {
          if (control.pending()) return 'pending';
          if (control.error()) return 'error';
          return 'ready';
        };
        return <output>{label()}</output>;
      }
      const account = currentQueryAccount();
      if (!account) throw new Error('Missing fixture account');
      queryClient.setQueryData(
        callKeys.voice('call-a', account.userId, account.session).queryKey,
        STATUS
      );
      const view = render(() => (
        <QueryClientProvider client={queryClient}>
          <Controls />
        </QueryClientProvider>
      ));
      control.execute('remove');
      await requested.promise;
      await view.findByText('pending');
      if (replacement === 'account-and-call')
        transport.get.mockResolvedValue(
          ok({
            ...STATUS,
            generation: '00000000-0000-4000-8000-00000000b071',
            botIdentity: 'bot|00000000-0000-4000-8000-00000000b071',
          })
        );
      batch(() => {
        if (replacement === 'generation') {
          queryClient.setQueryData(
            callKeys.voice('call-a', account.userId, account.session).queryKey,
            {
              ...STATUS,
              controlVersion: 4,
              generation: '00000000-0000-4000-8000-00000000b071',
            }
          );
          return;
        }
        queryClient.setQueryData(authKeys.userInfo.queryKey, {
          id: 'other-human',
          authenticated: true,
        });
        setViewer('other-human');
        setCallId('call-b');
      });
      await view.findByText('ready');
      const finished = Promise.withResolvers<void>();
      const unsubscribe = queryClient.getMutationCache().subscribe((event) => {
        if (event.type === 'updated' && event.mutation.state.status === 'error')
          finished.resolve();
      });
      late.reject(new Error('Synthetic request failure'));
      await finished.promise;
      unsubscribe();
      expect(view.container.textContent).toBe('ready');
      expect(control.pending()).toBe(false);
      expect(control.error()).toBe(false);
      expect(control.expectedParticipant()?.generation).toBe(
        '00000000-0000-4000-8000-00000000b071'
      );
    }
  );

  it('does not trust a late status from a replaced call while its current status is unknown', async () => {
    const late = Promise.withResolvers<Ok<VoiceParticipantStatus, unknown>>();
    const next = Promise.withResolvers<Ok<VoiceParticipantStatus, unknown>>();
    const nextRequested = Promise.withResolvers<void>();
    transport.get.mockImplementation((id: string) => {
      if (id === 'call-a') return late.promise;
      nextRequested.resolve();
      return next.promise;
    });
    const [callId, setCallId] = createSignal('call-a');
    let control!: ReturnType<typeof useVoiceParticipant>;
    function Controls() {
      control = useVoiceParticipant(callId, () => true);
      return (
        <output>
          {control.expectedParticipant()?.generation ?? 'unknown'}
        </output>
      );
    }
    const view = render(() => (
      <QueryClientProvider client={queryClient}>
        <Controls />
      </QueryClientProvider>
    ));
    expect(control.expectedParticipant()).toBeUndefined();
    setCallId('call-b');
    late.resolve(ok(STATUS));
    await nextRequested.promise;
    expect(transport.get).toHaveBeenCalledWith(
      'call-b',
      expect.any(AbortSignal)
    );
    expect(control.expectedParticipant()).toBeUndefined();
    expect(view.container.textContent).toBe('unknown');
    next.resolve(
      ok({
        ...STATUS,
        generation: '00000000-0000-4000-8000-00000000b071',
        botIdentity: 'bot|00000000-0000-4000-8000-00000000b071',
      })
    );
    await view.findByText('00000000-0000-4000-8000-00000000b071');
  });

  it('does not restore a stale fetched version over an acknowledged control', async () => {
    const account = currentQueryAccount();
    if (!account) throw new Error('Missing fixture account');
    const key = callKeys.voice(
      'call-a',
      account.userId,
      account.session
    ).queryKey;
    queryClient.setQueryData(key, STATUS);
    transport.get.mockResolvedValue(
      ok({ ...STATUS, controlVersion: 2, status: 'connecting' })
    );
    await queryClient.fetchQuery({
      ...voiceQueryOptions('call-a', account, true),
      staleTime: 0,
    });
    expect(queryClient.getQueryData(key)).toEqual(STATUS);
  });

  it('sends the captured generation and refuses a late response after account replacement', async () => {
    const account = currentQueryAccount();
    if (!account) throw new Error('Missing fixture account');
    let complete:
      | ((value: Ok<VoiceParticipantStatus, unknown>) => void)
      | undefined;
    let requested: (() => void) | undefined;
    const admitted = new Promise<void>((resolve) => {
      requested = resolve;
    });
    transport.remove.mockImplementation(() => {
      requested?.();
      return new Promise((resolve) => {
        complete = resolve;
      });
    });
    const pending = executeVoiceCommand({
      callId: 'call-a',
      account,
      command: 'remove',
      current: STATUS,
    });
    await admitted;
    expect(transport.remove).toHaveBeenCalledWith('call-a', {
      generation: STATUS.generation,
    });
    queryClient.setQueryData(authKeys.userInfo.queryKey, {
      id: 'other-human',
      authenticated: true,
    });
    complete?.(
      ok<VoiceParticipantStatus>({
        ...STATUS,
        controlVersion: 4,
        status: 'stopped',
      })
    );
    await expect(pending).rejects.toBeInstanceOf(QueryAccountChangedError);
    expect(
      queryClient.getQueryData(
        callKeys.voice('call-a', account.userId, account.session).queryKey
      )
    ).toBeUndefined();
  });
});
