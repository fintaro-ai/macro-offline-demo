import type { CallRecord } from '@service-call/client';
import { createRoot } from 'solid-js';
import { expect, it } from 'vitest';
import { createRecordingTimeline } from './recording-timeline';

it('plays ordered recording phases and seeks a transcript link within its file', () => {
  const first = {
    id: 'first-egress',
    startedAt: '2026-01-01T10:00:00Z',
    endedAt: '2026-01-01T10:00:10Z',
    recordingUrl: 'https://example.com/first.mp4',
  };
  const second = {
    id: 'second-egress',
    startedAt: '2026-01-01T10:03:00Z',
    endedAt: '2026-01-01T10:03:12Z',
    recordingUrl: 'https://example.com/second.mp4',
  };
  const record = {
    callId: 'call',
    createdBy: 'user',
    discussion: { kind: 'call_chat', call_id: 'call' },
    isActive: false,
    shareWithTeam: false,
    startedAt: first.startedAt,
    participants: [],
    guests: [],
    recordingPhases: [first, second],
    transcript: [
      {
        transcriptId: 'second-segment',
        recordingPhaseId: second.id,
        content: 'Second recording',
        sequenceNum: 1,
        speakerId: 'user',
        startedAt: '2026-01-01T10:03:05Z',
      },
    ],
  } satisfies CallRecord;

  createRoot((dispose) => {
    const media = document.createElement('video');
    const timeline = createRecordingTimeline(
      () => record,
      () => media
    );

    expect(timeline.recordingUrl()).toBe(first.recordingUrl);
    expect(timeline.canSeekToSeconds(60)).toBe(false);
    expect(timeline.canSeekToSeconds(185)).toBe(true);
    timeline.goToTranscriptSegment('second-segment');
    expect(timeline.recordingUrl()).toBe(second.recordingUrl);
    timeline.handleLoadedMetadata(media);
    expect(media.currentTime).toBe(5);
    expect(timeline.activeSequenceNum()).toBe(1);

    timeline.selectPhase(first.id);
    expect(timeline.recordingUrl()).toBe(first.recordingUrl);
    timeline.handleEnded();
    expect(timeline.recordingUrl()).toBe(second.recordingUrl);
    dispose();
  });
});
