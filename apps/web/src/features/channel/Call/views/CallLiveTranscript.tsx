import { CallTranscript } from '@block-call/component/CallTranscript';
import type { CallRecord } from '@service-call/client';
import { createMemo } from 'solid-js';

/**
 * The transcript stored so far for the call in progress, in the same parts the
 * saved call shows, so a segment looks identical during and after the call.
 */
export function CallLiveTranscript(props: { record: CallRecord }) {
  const timelineStartMs = createMemo(() => {
    const anchor = props.record.recordingStartedAt ?? props.record.startedAt;
    const ms = new Date(anchor).getTime();
    return Number.isFinite(ms) ? ms : null;
  });
  return (
    <CallTranscript.Root
      transcript={props.record.transcript}
      record={props.record}
      timelineStartMs={timelineStartMs()}
      active
    >
      <CallTranscript.ScrollArea>
        <CallTranscript.Content />
      </CallTranscript.ScrollArea>
      <CallTranscript.Scrollbar />
    </CallTranscript.Root>
  );
}
