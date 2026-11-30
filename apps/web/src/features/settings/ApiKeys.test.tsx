/**
 * @vitest-environment jsdom
 */

import { toast } from '@core/component/Toast/Toast';
import { ThrownResultError } from '@core/util/result';
import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiKeys } from './ApiKeys';

const mocks = vi.hoisted(() => ({
  createKey: vi.fn(),
  deleteKey: vi.fn(),
  invalidateUserInfo: vi.fn(() => Promise.resolve()),
  keys: [] as { id: string; name: string; createdAt: string }[],
}));

vi.mock('@core/mobile/isMobile', () => ({ isMobile: () => false }));
vi.mock('@core/component/Toast/Toast', () => ({
  toast: { success: vi.fn(), failure: vi.fn() },
}));
vi.mock('@entity', () => ({ formatRelativeTimestamp: () => '' }));
vi.mock('@queries/auth/user-info', () => ({
  invalidateUserInfo: mocks.invalidateUserInfo,
}));
vi.mock('@queries/user-api-keys/user-api-keys', () => ({
  useUserApiKeysQuery: () => ({
    isLoading: false,
    isError: false,
    data: mocks.keys,
  }),
  useCreateUserApiKeyMutation: () => ({
    isPending: false,
    mutateAsync: mocks.createKey,
  }),
  useDeleteUserApiKeyMutation: () => ({
    isPending: false,
    mutateAsync: mocks.deleteKey,
  }),
}));

const sessionGone = () =>
  new ThrownResultError([
    { code: 'UNAUTHORIZED', message: 'no access token to refresh' },
  ]);

let motionStyles: HTMLStyleElement;
beforeEach(() => {
  motionStyles = document.createElement('style');
  // jsdom never fires animation events, so presence would keep closed dialogs mounted.
  motionStyles.textContent =
    '* { transition-duration: 0s; animation-name: none; }';
  document.head.append(motionStyles);
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  );
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  mocks.keys = [];
  motionStyles.remove();
  vi.unstubAllGlobals();
});

describe('ApiKeys', () => {
  it('focuses the name field each time the create dialog opens', async () => {
    render(() => <ApiKeys />);

    const [createButton] = screen.getAllByRole('button', {
      name: 'Create key',
    });
    createButton.focus();
    fireEvent.click(createButton);

    const name = await screen.findByPlaceholderText('e.g. CI, local scripts');
    await vi.waitFor(() => expect(document.activeElement).toBe(name));

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    fireEvent.click(createButton);

    const reopenedName = await screen.findByPlaceholderText(
      'e.g. CI, local scripts'
    );
    await vi.waitFor(() => expect(document.activeElement).toBe(reopenedName));
  });

  it('sends an expired session to sign-in instead of showing the refresh error', async () => {
    mocks.createKey.mockRejectedValueOnce(sessionGone());
    render(() => <ApiKeys />);

    fireEvent.click(screen.getAllByRole('button', { name: 'Create key' })[0]);
    const name = await screen.findByPlaceholderText('e.g. CI, local scripts');
    fireEvent.input(name, { target: { value: 'Codex-Test' } });
    const dialog = await screen.findByRole('dialog');
    const submit = [...dialog.querySelectorAll('button')].find(
      (button) => button.textContent?.trim() === 'Create key'
    );
    expect(submit).toBeDefined();
    fireEvent.click(submit!);

    await vi.waitFor(() =>
      expect(toast.failure).toHaveBeenCalledWith(
        'Your session has expired. Sign in again to continue.'
      )
    );
    expect(toast.failure).not.toHaveBeenCalledWith(
      'no access token to refresh'
    );
    expect(mocks.invalidateUserInfo).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('keeps other create failures as they are', async () => {
    mocks.createKey.mockRejectedValueOnce(new Error('limit reached'));
    render(() => <ApiKeys />);

    fireEvent.click(screen.getAllByRole('button', { name: 'Create key' })[0]);
    const name = await screen.findByPlaceholderText('e.g. CI, local scripts');
    fireEvent.input(name, { target: { value: 'Codex-Test' } });
    const dialog = await screen.findByRole('dialog');
    const submit = [...dialog.querySelectorAll('button')].find(
      (button) => button.textContent?.trim() === 'Create key'
    );
    fireEvent.click(submit!);

    await vi.waitFor(() =>
      expect(toast.failure).toHaveBeenCalledWith('limit reached')
    );
    expect(mocks.invalidateUserInfo).not.toHaveBeenCalled();
  });

  it('sends an expired session to sign-in when deleting a key', async () => {
    mocks.keys = [
      { id: 'k1', name: 'Codex-Test', createdAt: '2026-11-16T00:00:00Z' },
    ];
    mocks.deleteKey.mockRejectedValueOnce(sessionGone());
    render(() => <ApiKeys />);

    fireEvent.click(
      await screen.findByRole('button', { name: 'Delete Codex-Test' })
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Delete key' }));

    await vi.waitFor(() =>
      expect(toast.failure).toHaveBeenCalledWith(
        'Your session has expired. Sign in again to continue.'
      )
    );
    expect(toast.failure).not.toHaveBeenCalledWith('Failed to delete API key');
    expect(mocks.invalidateUserInfo).toHaveBeenCalledTimes(1);
  });
});
