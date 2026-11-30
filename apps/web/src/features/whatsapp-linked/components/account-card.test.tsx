import { cleanup, render, screen } from '@solidjs/testing-library';
import { afterEach, describe, expect, it } from 'vitest';
import { ConnectCard } from './account-card';

afterEach(cleanup);

const note =
  /unofficial WhatsApp client.*ban accounts.*disappearing messages.*Disconnecting WhatsApp in .* deletes those chats, with their history and media, for everyone they are shared with/s;

describe('ConnectCard', () => {
  it.each([
    ['not linked', { reconnect: false, phone: false }, 'Connect'],
    ['signed out', { reconnect: true, phone: false }, 'Reconnect'],
  ])('shows the risk note when %s', (_, state, button) => {
    render(() => (
      <ConnectCard {...state} pending={false} onConnect={() => {}} />
    ));
    expect(screen.getByText(note)).toBeTruthy();
    expect(screen.getByRole('button', { name: button })).toBeTruthy();
  });

  it('shows the risk note on a phone, where there is no Connect', () => {
    render(() => (
      <ConnectCard
        reconnect={false}
        phone
        pending={false}
        onConnect={() => {}}
      />
    ));
    expect(screen.getByText(note)).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
