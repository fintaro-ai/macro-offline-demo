// @vitest-environment jsdom
import { cleanup, render, screen } from '@solidjs/testing-library';
import { afterEach, expect, it, vi } from 'vitest';
import {
  RECORDING_PRIVACY_URL,
  RecordingNotice,
} from '../../channel/Call/views/CallRecordingNotice';
import { MeetingSessionProvider } from '../meeting-session-provider';
import { createMeetingSessionLifecycle } from '../primitives/meeting-session-lifecycle';
import { MeetingPage } from './meeting-page';

const callContext = vi.hoisted(() => ({
  recordingEnabled: false as boolean | undefined,
}));
vi.mock('../../channel/Call/CallContext', () => ({
  useCallContext: () => ({
    recordingEnabled: () => callContext.recordingEnabled,
  }),
}));

afterEach(() => {
  cleanup();
  callContext.recordingEnabled = false;
});

const NOTICE = 'Recording and transcription are running.';

function renderPreJoin(options: {
  recordingEnabled: boolean | undefined;
  authenticated: boolean;
}) {
  render(() => (
    <MeetingSessionProvider>
      <MeetingPage
        source={() => ({
          kind: 'ready',
          title: 'Call',
          channelId: null,
          scheduledStart: null,
          scheduledEnd: null,
          recordingEnabled: options.recordingEnabled,
        })}
        authenticated={() => options.authenticated}
        author={() => 'Member'}
        onCopy={async () => {}}
        mediaAccess={{
          request: async () => {
            throw new DOMException('Denied', 'NotAllowedError');
          },
        }}
        session={{
          lifecycle: createMeetingSessionLifecycle(),
          shareToken: () => 'token',
          isInCall: () => false,
          activeCallId: () => null,
          join: async () => {
            throw new Error('Must not join');
          },
          release: async () => {},
          connect: async () => {},
          disconnect: async () => {},
        }}
        renderCall={() => <div>Connected</div>}
      />
    </MeetingSessionProvider>
  ));
}

it.each([{ authenticated: true }, { authenticated: false }])(
  'pre-join shows the recording notice with the privacy link (member=$authenticated)',
  ({ authenticated }) => {
    renderPreJoin({ recordingEnabled: true, authenticated });
    const note = screen.getByRole('note');
    expect(note.textContent).toContain(NOTICE);
    const link = screen.getByRole('link', { name: 'Privacy information' });
    expect(link.getAttribute('href')).toBe('https://fintaro.ai/datenschutz');
    expect(RECORDING_PRIVACY_URL).toBe('https://fintaro.ai/datenschutz');
  }
);

it.each([
  { authenticated: true, recordingEnabled: false },
  { authenticated: false, recordingEnabled: false },
])(
  'pre-join hides the recording notice only for an explicit false ($authenticated)',
  (options) => {
    renderPreJoin(options);
    expect(screen.queryByRole('note')).toBeNull();
    expect(screen.queryByText(NOTICE, { exact: false })).toBeNull();
  }
);

it.each([{ authenticated: true }, { authenticated: false }])(
  'pre-join keeps the recording notice when the flag is missing (member=$authenticated)',
  ({ authenticated }) => {
    renderPreJoin({ recordingEnabled: undefined, authenticated });
    expect(screen.getByRole('note').textContent).toContain(NOTICE);
  }
);

it('the in-call notice follows the active call', async () => {
  const { CallInCallRecordingNotice } = await import(
    '../../channel/Call/views/CallRecordingNotice'
  );
  callContext.recordingEnabled = true;
  render(() => <CallInCallRecordingNotice />);
  expect(screen.getByRole('note').textContent).toContain(NOTICE);
  expect(
    screen
      .getByRole('link', { name: 'Privacy information' })
      .getAttribute('href')
  ).toBe(RECORDING_PRIVACY_URL);
  cleanup();
  callContext.recordingEnabled = false;
  render(() => <CallInCallRecordingNotice />);
  expect(screen.queryByRole('note')).toBeNull();
  cleanup();
  callContext.recordingEnabled = undefined;
  render(() => <CallInCallRecordingNotice />);
  expect(screen.getByRole('note')).toBeTruthy();
});

it('RecordingNotice hides for false and shows for true and undefined', () => {
  render(() => <RecordingNotice recordingEnabled={false} />);
  expect(screen.queryByRole('note')).toBeNull();
  cleanup();
  render(() => <RecordingNotice recordingEnabled={undefined} />);
  expect(screen.getByRole('note')).toBeTruthy();
  cleanup();
  render(() => <RecordingNotice recordingEnabled={true} />);
  expect(screen.getByRole('note')).toBeTruthy();
});
