import { fireAndForget } from '@core/util/fireAndForget';
import type { CallRecord } from '@service-call/client';
import { type Accessor, createMemo, createSignal } from 'solid-js';
import { createStore } from 'solid-js/store';
import {
  seekDedupeKey,
  shouldCoalesceSeekGenerationBump,
} from '../component/CallRecording/call-recording-utils';
import {
  getActiveTranscriptSequenceNum,
  getSegmentVideoSeconds,
  sortTranscriptSegments,
} from '../component/transcript-playback';

type RecordingTimelineState = {
  playbackSeconds: number;
  allowFutureLead: boolean;
  videoSeekGeneration: number;
};

/** Coordinate media events, transcript seeks and the active transcript segment. */
export function createRecordingTimeline(
  record: Accessor<CallRecord>,
  videoRef: Accessor<HTMLVideoElement | undefined>
) {
  const [state, setState] = createStore<RecordingTimelineState>({
    playbackSeconds: 0,
    allowFutureLead: true,
    videoSeekGeneration: 0,
  });
  const sortedTranscript = createMemo(() =>
    sortTranscriptSegments(record().transcript)
  );

  let lastVideoSeekBumpKey: string | null = null;
  let lastVideoSeekBumpAtMs = 0;

  const phases = createMemo(() =>
    (record().recordingPhases ?? []).filter((phase) => phase.recordingUrl)
  );
  const [selection, setSelection] = createSignal<{
    callId: string;
    phaseId: string;
  }>();
  const selectedPhase = createMemo(() => {
    const selected = selection();
    return (
      phases().find(
        (phase) =>
          selected?.callId === record().callId && phase.id === selected.phaseId
      ) ?? phases()[0]
    );
  });
  const multiplePhases = () => (record().recordingPhases?.length ?? 0) > 1;
  const recordingUrl = () =>
    selectedPhase()?.recordingUrl ?? record().recordingUrl;
  const mediaStartMs = () =>
    Date.parse(
      selectedPhase()?.startedAt ??
        record().recordingStartedAt ??
        record().startedAt
    );
  const timelineStartMs = createMemo(() => {
    const ms = multiplePhases()
      ? Date.parse(record().startedAt)
      : mediaStartMs();
    return Number.isFinite(ms) ? ms : null;
  });
  let pending:
    | { callId: string; phaseId: string; seconds: number; autoplay: boolean }
    | undefined;
  // A programmatic seek and its seeked event share one generation within 45ms.
  // Only seeks bump the generation used to restart transcript following.
  const bumpVideoSeekGeneration = (seconds: number) => {
    if (!Number.isFinite(seconds)) return;
    const key = seekDedupeKey(seconds);
    const now = performance.now();
    if (
      shouldCoalesceSeekGenerationBump(
        key,
        now,
        lastVideoSeekBumpKey,
        lastVideoSeekBumpAtMs
      )
    )
      return;
    lastVideoSeekBumpKey = key;
    lastVideoSeekBumpAtMs = now;
    setState('videoSeekGeneration', (n) => n + 1);
  };

  const activeSequenceNum = createMemo(() =>
    getActiveTranscriptSequenceNum(
      multiplePhases()
        ? sortedTranscript().filter(
            (segment) => segment.recordingPhaseId === selectedPhase()?.id
          )
        : sortedTranscript(),
      state.playbackSeconds,
      mediaStartMs(),
      state.allowFutureLead
    )
  );

  const handleTimeUpdate = (
    seconds: number,
    source: 'playback' | 'seeking' | 'seeked'
  ) => {
    setState({
      playbackSeconds: seconds,
      allowFutureLead: source === 'playback',
    });
    if (source === 'seeked') bumpVideoSeekGeneration(seconds);
  };

  const seekWithinPhase = (seconds: number) => {
    if (!Number.isFinite(seconds)) return;
    const video = videoRef();
    let maxTime = seconds;
    if (video && Number.isFinite(video.duration)) {
      maxTime = video.duration;
    }
    const targetSeconds = Math.max(0, Math.min(seconds, maxTime));

    setState({ playbackSeconds: targetSeconds, allowFutureLead: false });
    bumpVideoSeekGeneration(targetSeconds);

    if (video) video.currentTime = targetSeconds;
  };

  const selectPhase = (phaseId: string, seconds = 0, autoplay = false) => {
    const phase = phases().find((candidate) => candidate.id === phaseId);
    if (!phase) return;
    if (phase.id === selectedPhase()?.id && !pending) {
      seekWithinPhase(seconds);
      return;
    }

    pending = { callId: record().callId, phaseId, seconds, autoplay };
    setSelection({ callId: record().callId, phaseId });
    setState({ playbackSeconds: seconds, allowFutureLead: false });
    bumpVideoSeekGeneration(seconds);
  };

  const handleLoadedMetadata = (video: HTMLVideoElement) => {
    if (!pending) return;
    const phase = selectedPhase();
    if (pending.callId !== record().callId || pending.phaseId !== phase?.id) {
      pending = undefined;
      return;
    }
    if (video.currentSrc && video.currentSrc !== phase.recordingUrl) return;

    const target = pending;
    pending = undefined;
    seekWithinPhase(target.seconds);
    if (target.autoplay) fireAndForget(video.play(), 'call-recording');
  };

  const handleEnded = () => {
    const index = phases().findIndex(
      (phase) => phase.id === selectedPhase()?.id
    );
    const next = phases()[index + 1];
    if (next) selectPhase(next.id, 0, true);
  };

  const phaseAtSeconds = (seconds: number) => {
    const start = timelineStartMs();
    if (start === null || !Number.isFinite(seconds)) return;
    const instant = start + seconds * 1000;
    return phases().findLast(
      (phase) =>
        Date.parse(phase.startedAt) <= instant &&
        (!phase.endedAt || instant < Date.parse(phase.endedAt))
    );
  };

  const canSeekToSeconds = (seconds: number) =>
    multiplePhases() ? !!phaseAtSeconds(seconds) : !!recordingUrl();

  const seekToSeconds = (seconds: number) => {
    if (!multiplePhases()) {
      seekWithinPhase(seconds);
      return;
    }

    const start = timelineStartMs();
    const phase = phaseAtSeconds(seconds);
    if (start !== null && phase) {
      selectPhase(
        phase.id,
        seconds + (start - Date.parse(phase.startedAt)) / 1000
      );
    }
  };

  const goToTranscriptSegment = (transcriptId: string) => {
    const segment = sortedTranscript().find(
      (s) => s.transcriptId === transcriptId
    );
    if (!segment) return;
    if (multiplePhases()) {
      const phase = phases().find(
        (phase) => phase.id === segment.recordingPhaseId
      );
      if (!phase) return;
      const seconds = getSegmentVideoSeconds(
        segment,
        Date.parse(phase.startedAt)
      );
      if (seconds !== null) selectPhase(phase.id, seconds);
      return;
    }

    const seconds = getSegmentVideoSeconds(segment, timelineStartMs());
    if (seconds !== null) seekWithinPhase(seconds);
  };

  return {
    phases,
    selectedPhase,
    multiplePhases,
    recordingUrl,
    selectPhase,
    handleLoadedMetadata,
    handleEnded,
    timelineStartMs,
    activeSequenceNum,
    handleTimeUpdate,
    seekToSeconds,
    canSeekToSeconds,
    goToTranscriptSegment,
    sortedTranscript,
    videoSeekGeneration: () => state.videoSeekGeneration,
  };
}
