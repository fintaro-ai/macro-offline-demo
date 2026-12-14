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
    // The field is named for what it holds; its button for what it does.
    const link = screen.getByRole<HTMLInputElement>('textbox', {
      name: 'Invite link',
    });
    expect(link.value).toContain('?demo-connect=join#offer=ML2.');
    expect(screen.queryByRole('textbox', { name: 'Copy link' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Copy link' })).toBeTruthy();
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
    expect(screen.getByRole('textbox', { name: 'Your reply' })).toBeTruthy();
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

  it('ends a dead invite: no QR, link or countdown, only why and New invite', async () => {
    const { live, emit } = await liveOverFake();
    live.openDialog();
    render(() => <LiveTogetherDialog live={live} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Go live' }));
    await screen.findByRole('img', { name: 'QR code to join' });
    emit({
      state: 'error',
      role: 'a',
      route: 'direct',
      network: 'direct',
      reason: 'no-path',
    });
    expect((await screen.findByRole('alert')).textContent).toContain(
      'No direct path found'
    );
    expect(screen.queryByRole('img', { name: 'QR code to join' })).toBeNull();
    expect(screen.queryByLabelText('Invite link')).toBeNull();
    expect(screen.queryByText(/Waiting for Device B/)).toBeNull();
    expect(screen.queryByLabelText('Reply from Device B')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Connect' })).toBeNull();
    expect(screen.getByRole('button', { name: 'New invite' })).toBeTruthy();
  });

  it('says why a reply is wrong under the field and keeps the invite', async () => {
    const { live, emit } = await liveOverFake();
    live.openDialog();
    render(() => <LiveTogetherDialog live={live} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Go live' }));
    await screen.findByRole('img', { name: 'QR code to join' });
    emit({ state: 'waiting', role: 'a', route: 'direct', network: 'direct' });
    const reply = screen.getByLabelText<HTMLInputElement>(
      'Reply from Device B'
    );
    // Typed text that is no code: Connect says why instead of staying grey.
    fireEvent.input(reply, { target: { value: 'abc' } });
    fireEvent.blur(reply);
    expect((await screen.findByRole('alert')).textContent).toBe(
      "That isn't a valid code. Copy all of it."
    );
    const connect = screen.getByRole('button', { name: 'Connect' });
    expect(connect.hasAttribute('disabled')).toBe(false);
    // Pasted text shaped like a code that is none: refused, and the reason
    // stays when focus leaves the field (as it does on the way to Connect).
    fireEvent.input(reply, {
      target: { value: 'ML2.xxxxxxxxxxxxxxxxxxxxxxxx' },
    });
    expect((await screen.findByRole('alert')).textContent).toBe(
      "That isn't a valid code. Copy all of it."
    );
    fireEvent.blur(reply);
    expect(screen.getByRole('alert').textContent).toBe(
      "That isn't a valid code. Copy all of it."
    );
    fireEvent.input(reply, { target: { value: '' } });
    // A reply to an older invite is refused; this invite still waits.
    fireEvent.input(reply, {
      target: { value: 'ML2.aaOld1~reply-to-an-older-invite' },
    });
    expect((await screen.findByRole('alert')).textContent).toBe(
      'This reply belongs to another invite. Paste the reply to this invite.'
    );
    expect(screen.getByRole('img', { name: 'QR code to join' })).toBeTruthy();
    expect(screen.getByText(/Waiting for Device B/)).toBeTruthy();
  });

  it('shows the host invite only once the host answers, with its route', async () => {
    const { live, emit } = await liveOverFake({ kind: 'host' });
    render(() => <LiveTogetherDialog live={live} />);
    emit({
      state: 'connecting',
      role: 'a',
      route: 'host',
      invite: 'http://192.168.1.20:8080/?demo-connect=join#pair=guest',
    });
    // Not yet answered: no dialog, so a refused link never shows an invite.
    expect(live.state.dialogOpen).toBe(false);
    // Opened by hand meanwhile: only "Connecting", never the direct route.
    live.openDialog();
    expect(await screen.findByText('Connecting…')).toBeTruthy();
    expect(screen.queryByRole('img', { name: 'QR code to join' })).toBeNull();
    expect(screen.queryByText(/directly on the local network/)).toBeNull();
    emit({
      state: 'waiting',
      role: 'a',
      route: 'host',
      network: 'wlan',
      invite: 'http://192.168.1.20:8080/?demo-connect=join#pair=guest',
    });
    expect(
      await screen.findByText(
        /Waiting for Device B · through the host on Wi-Fi/
      )
    ).toBeTruthy();
    expect(
      screen.getByRole<HTMLInputElement>('textbox', {
        name: 'Link for Device B',
      }).value
    ).toContain('#pair=guest');
  });

  it('turns an expired reply into a way to paste a new invite', async () => {
    const { live, emit } = await liveOverFake({ kind: 'offer' });
    render(() => <LiveTogetherDialog live={live} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Join' }));
    await screen.findByRole('button', { name: 'Copy reply' });
    emit({
      state: 'error',
      role: 'b',
      route: 'direct',
      network: 'direct',
      reason: 'expired',
    });
    expect((await screen.findByRole('alert')).textContent).toBe(
      'The invite expired.'
    );
    expect(screen.getByText('Ask Device A for a new invite.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Copy reply' })).toBeNull();
    expect(screen.queryByText(/Waiting for Device A/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Paste a new invite' }));
    expect(await screen.findByLabelText('Paste invite')).toBeTruthy();
  });
});
