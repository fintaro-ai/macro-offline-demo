import { cleanup, render, screen } from '@solidjs/testing-library';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { IncomingChannelCallsContext } from '../context/incoming-channel-calls';
import { IncomingMeetingInvitationsContext } from '../context/incoming-meeting-invitations';
import type { IncomingChannelCall } from '../core/incoming-channel-calls';
import { IncomingCallNotifications } from './incoming-call-notifications';

const titleBar = vi.hoisted(() => ({ value: false }));

// The one seam that says whether a title bar holds the page's top 40px: the
// platform's own, or the demo's desktop tabs.
vi.mock('@components/app/tab-layout/desktop-tabs-support', () => ({
  hasDesktopTitleBar: () => titleBar.value,
}));
vi.mock('@channel/Call/CallStartedNotifier', () => ({
  MAX_RING_DURATION_MS: 30_000,
}));
vi.mock('@core/component/UserIcon', () => ({ UserIcon: () => null }));
vi.mock('@solid-primitives/resize-observer', () => ({
  createElementSize: () => ({ width: 480, height: 82 }),
}));

beforeEach(() => {
  titleBar.value = false;
});
afterEach(cleanup);

const CALL: IncomingChannelCall = {
  callId: 'call-1',
  channelId: 'channel-1',
  callerId: 'macro|ada@example.com',
  callerName: 'Ada Lovelace',
  place: { kind: 'direct' },
  expiresAt: new Date(Date.now() + 30_000).toISOString(),
};

function renderStack() {
  render(() => (
    <IncomingChannelCallsContext.Provider
      value={{ calls: () => [CALL], join: vi.fn(), decline: vi.fn() }}
    >
      <IncomingMeetingInvitationsContext.Provider
        value={{ invitations: () => [], answer: vi.fn(), dismiss: vi.fn() }}
      >
        <IncomingCallNotifications />
      </IncomingMeetingInvitationsContext.Provider>
    </IncomingChannelCallsContext.Provider>
  ));
  return screen.getByRole('region', { name: 'Incoming calls' });
}

it('starts at the top of the window without a desktop title bar', () => {
  const region = renderStack();

  expect(region.className).not.toContain('top-10');
  expect(region.className).toContain('safe-top');
});

it('starts below the desktop title bar when the seam says there is one', () => {
  titleBar.value = true;

  const region = renderStack();

  expect(region.className).toContain('top-10');
  expect(region.className).not.toContain('safe-top');
});
