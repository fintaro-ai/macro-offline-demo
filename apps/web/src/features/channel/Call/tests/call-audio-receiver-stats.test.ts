import type { AudioReceiverStats, Room } from 'livekit-client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ExpectedVoiceParticipant } from '../core/voice-participant';

const analytics = vi.hoisted(() => ({ track: vi.fn() }));
vi.mock('@app/lib/analytics/analytics', () => ({ analytics }));

import { startReceiverStatsSampling } from '../call-audio-receiver-stats';

const generation = '00000000-0000-4000-8000-00000000b070';
const identity = `bot|${generation}`;
afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe('voice receiver statistics ownership', () => {
  it.each([false, true])(
    'discards a delayed sample after lifecycle replacement: %s',
    async (replace) => {
      vi.useFakeTimers();
      const late = Promise.withResolvers<AudioReceiverStats>();
      const getReceiverStats = vi
        .fn()
        .mockResolvedValueOnce({
          concealedSamples: 14_400,
          totalSamplesDuration: 30,
          packetsReceived: 1_500,
          packetsLost: 0,
        })
        .mockReturnValueOnce(late.promise);
      const track = { kind: 'audio', getReceiverStats };
      const participant = {
        identity,
        isAgent: true,
        attributes: {
          'macro.voice.role': 'speaking',
          'macro.voice.generation': generation,
        },
        getTrackPublication: () => ({ track }),
      };
      const room = {
        remoteParticipants: new Map([[identity, participant]]),
      } as unknown as Room;
      let expected: ExpectedVoiceParticipant | undefined = {
        generation,
        botIdentity: identity,
      };
      const stop = startReceiverStatsSampling(
        room,
        { channelId: 'channel', callId: 'call' },
        () => expected
      );
      await vi.advanceTimersByTimeAsync(30_000);
      await vi.advanceTimersByTimeAsync(30_000);
      expect(getReceiverStats).toHaveBeenCalledTimes(2);
      if (replace) expected = undefined;
      late.resolve({
        concealedSamples: 28_800,
        totalSamplesDuration: 60,
        packetsReceived: 3_000,
        packetsLost: 0,
      } as AudioReceiverStats);
      await vi.advanceTimersByTimeAsync(0);
      stop();
      if (replace) expect(analytics.track).not.toHaveBeenCalled();
      else
        expect(analytics.track).toHaveBeenCalledExactlyOnceWith(
          'call_audio_receiver_stats',
          expect.objectContaining({ callId: 'call', sampledIntervals: 1 })
        );
    }
  );
});
