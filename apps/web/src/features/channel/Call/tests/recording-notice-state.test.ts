import type { CallTokenResponse } from '@service-call/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createCallSessionController } from '../CallSessionController';
import type { NativeCallState } from '../native-call-state';
import {
  createRecordingNoticeState,
  isRecordingNoticeVisible,
} from '../recording-notice-state';

const native = vi.hoisted(() => ({ enabled: true }));
const rooms = vi.hoisted(() => ({
  handlers: new Map<string, (...args: unknown[]) => void>(),
}));

vi.mock('../use-callkit', () => ({
  isNativeCallEnabled: () => native.enabled,
  startNativeCallKitOutgoingCall: vi.fn(async () => undefined),
  endCallKitCall: vi.fn(async () => undefined),
  syncNativeCallStateAfterLeave: vi.fn(async () => undefined),
}));
vi.mock('livekit-client', () => ({
  Room: class {
    localParticipant = {
      identity: 'local',
      isAgent: false,
      getTrackPublication: () => undefined,
    };
    remoteParticipants = new Map();
    on(event: string, handler: (...args: unknown[]) => void) {
      rooms.handlers.set(event, handler);
    }
    removeAllListeners() {}
    connect = async () => undefined;
    disconnect = vi.fn(async () => undefined);
  },
  RoomEvent: Object.fromEntries(
    [
      'ConnectionStateChanged',
      'ParticipantConnected',
      'ParticipantDisconnected',
      'TrackPublished',
      'TrackUnpublished',
      'TrackSubscribed',
      'TrackUnsubscribed',
      'TrackMuted',
      'TrackUnmuted',
      'LocalTrackPublished',
      'LocalTrackUnpublished',
      'ActiveSpeakersChanged',
    ].map((event) => [event, event])
  ),
  Track: { Source: { ScreenShare: 'screen_share', Microphone: 'microphone' } },
}));
vi.mock('../call-audio-receiver-stats', () => ({
  startReceiverStatsSampling: () => () => undefined,
}));

const { createLivekitJsCallController } = await import(
  '../LivekitJsCallController'
);

function token(recordingEnabled: boolean | undefined) {
  return {
    callId: 'call-1',
    channelId: 'channel-1',
    roomName: 'room-1',
    serverUrl: 'wss://example.com',
    token: 'rtc-token',
    participantId: 'user',
    started: false,
    shareToken: null,
    recordingEnabled,
  } as unknown as CallTokenResponse;
}

beforeEach(() => {
  native.enabled = true;
  rooms.handlers.clear();
});

describe('recording notice visibility', () => {
  it.each([
    [true, true],
    [false, false],
    [undefined, true],
  ])('flag %s -> visible %s', (flag, visible) => {
    expect(isRecordingNoticeVisible(flag)).toBe(visible);
  });

  it('starts unknown, not off', () => {
    expect(createRecordingNoticeState().recordingEnabled()).toBeUndefined();
  });
});

describe('recording flag reaches the store on every connect path', () => {
  it.each([true, false, undefined])(
    'native channel call stores the token flag %s',
    async (flag) => {
      const state = createRecordingNoticeState();
      state.set(flag === undefined ? true : !flag);
      const controller = createCallSessionController({
        nativeCall: {
          snapshot: () => null,
          bootstrapChannelId: () => null,
        } as unknown as NativeCallState,
        setRecordingEnabled: state.set,
        jsConnect: vi.fn(async () => undefined),
        jsDisconnect: vi.fn(async () => undefined),
        clearOptimisticJoin: vi.fn(),
      });
      await controller.connectWithToken(token(flag));
      expect(state.recordingEnabled()).toBe(flag);
    }
  );

  it('keeps the flag across a reconnect after the store was reset', async () => {
    const state = createRecordingNoticeState();
    let current: unknown = null;
    const controller = createLivekitJsCallController({
      room: () => current as never,
      setRoom: (next) => {
        current = next;
      },
      state: () =>
        ({
          activeChannelId: null,
          activeCallId: null,
          connectionState: 'disconnected',
        }) as never,
      currentMicrophoneCaptureOptions: () => ({}),
      viewQuality: () => 'auto' as const,
      isActiveConnectionState: (value) => value === 'connected',
      cancelPendingMediaSetup: () => undefined,
      nextMediaSetupVersion: () => 1,
      finishLocalMediaSetup: async () => undefined,
      destroyProcessors: () => undefined,
      resetState: state.reset,
      setConnectionState: () => undefined,
      setActiveCall: (_channelId, _callId, recordingEnabled) =>
        state.set(recordingEnabled),
      setDuplicateConnectCallId: () => undefined,
      setInitialMediaState: () => undefined,
      setRemoteParticipants: () => undefined,
      clearOptimisticJoin: () => undefined,
      bumpTrackVersion: () => undefined,
      bumpSpeakerVersion: () => undefined,
      setScreenSharing: () => undefined,
      playSound: () => undefined,
    });
    await controller.connect(token(true));
    expect(state.recordingEnabled()).toBe(true);
    state.reset();
    expect(state.recordingEnabled()).toBeUndefined();
    rooms.handlers.get('ConnectionStateChanged')?.('connected');
    expect(state.recordingEnabled()).toBe(true);
  });
});
