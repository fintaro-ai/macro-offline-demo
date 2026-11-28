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

const callContext = vi.hoisted(() => ({ recordingEnabled: false }));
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
  { authenticated: true, recordingEnabled: undefined },
])(
  'pre-join hides the recording notice unless the service says true ($recordingEnabled)',
  (options) => {
    renderPreJoin(options);
    expect(screen.queryByRole('note')).toBeNull();
    expect(screen.queryByText(NOTICE, { exact: false })).toBeNull();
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
});

it('RecordingNotice renders nothing for false and undefined', () => {
  render(() => <RecordingNotice recordingEnabled={false} />);
  render(() => <RecordingNotice recordingEnabled={undefined} />);
  expect(screen.queryByRole('note')).toBeNull();
});
