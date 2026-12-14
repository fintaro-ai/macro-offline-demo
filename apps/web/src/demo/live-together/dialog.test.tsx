import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./notices', () => ({
  notices: {
    connected: vi.fn(),
    note: vi.fn(),
    ended: vi.fn(),
    linkError: vi.fn(),
  },
}));
vi.mock('@core/mobile/isMobile', () => ({ isMobile: () => false }));
vi.mock('@core/mobile/isTouchDevice', () => ({ isTouchDevice: () => false }));

import { LiveTogetherDialog } from './dialog';
import { liveOverFake } from './fake-live';

beforeEach(() => {
  vi.stubGlobal('scrollTo', vi.fn());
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
  vi.unstubAllGlobals();
});

describe('Live together dialog', () => {
  it('starts an invite with a QR code and connects on a pasted reply', async () => {
    const { live, api, emit } = await liveOverFake();
    live.openDialog();
    render(() => <LiveTogetherDialog live={live} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Go live' }));
    expect(
      await screen.findByRole('img', { name: 'QR code to join' })
    ).toBeTruthy();
    const link = screen.getByLabelText<HTMLInputElement>('Copy link');
    expect(link.value).toContain('?demo-connect=join#offer=ML2.');
    emit({
      state: 'waiting',
      role: 'a',
      route: 'direct',
      network: 'direct',
      expiresAt: Date.now() + 120_000,
    });
    expect(await screen.findByText(/Invite expires in 2:00/)).toBeTruthy();

    const reply = screen.getByLabelText<HTMLInputElement>(
      'Reply from Device B'
    );
    fireEvent.input(reply, {
      target: { value: 'ML2.aa~reply-code-for-tests' },
    });
    expect(api.accept).toHaveBeenCalledWith('ML2.aa~reply-code-for-tests');
  });

  it('joins a scanned invite only after a click on Join', async () => {
    const { live, api } = await liveOverFake({ kind: 'offer' });
    render(() => <LiveTogetherDialog live={live} />);
    expect(await screen.findByText('Invite from Device A')).toBeTruthy();
    expect(api.answer).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Join' }));
    expect(api.answer).toHaveBeenCalledWith(undefined);
    expect(
      await screen.findByRole('button', { name: 'Copy reply' })
    ).toBeTruthy();
  });

  it('says why a pasted code is wrong, inline', async () => {
    const { live } = await liveOverFake();
    live.openDialog('join');
    render(() => <LiveTogetherDialog live={live} />);
    const field =
      await screen.findByLabelText<HTMLInputElement>('Paste invite');
    fireEvent.input(field, { target: { value: 'ML2.aa~not-an-invite' } });
    fireEvent.click(screen.getByRole('button', { name: 'Join' }));
    expect((await screen.findByRole('alert')).textContent).toBe(
      "That's a reply, not an invite."
    );
  });

  it('replaces an expired invite with New invite', async () => {
    const { live, api, emit } = await liveOverFake();
    live.openDialog();
    render(() => <LiveTogetherDialog live={live} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Go live' }));
    await screen.findByRole('img', { name: 'QR code to join' });
    emit({
      state: 'error',
      role: 'a',
      route: 'direct',
      network: 'direct',
      reason: 'expired',
    });
    expect(await screen.findByText('The invite expired.')).toBeTruthy();
    expect(screen.queryByRole('img', { name: 'QR code to join' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'New invite' }));
    expect(api.offer).toHaveBeenCalledTimes(2);
  });
});
