import { CallTranscript } from '@block-call/component/CallTranscript';
import type { CallRecord } from '@service-call/client';
import { createResizeObserver } from '@solid-primitives/resize-observer';
import { createMemo, createSignal } from 'solid-js';

/** How close to the end the reader must be for new segments to keep following. */
const END_SLACK_PX = 48;

/**
 * The transcript stored so far for the call in progress, in the same parts the
 * saved call shows, so a segment looks identical during and after the call.
 * It stays at the newest segment until the reader scrolls up, and follows again
 * once they scroll back to the end.
 */
export function CallLiveTranscript(props: { record: CallRecord }) {
  const [scroller, setScroller] = createSignal<HTMLDivElement>();
  const [content, setContent] = createSignal<HTMLDivElement>();
  let atEnd = true;
  const timelineStartMs = createMemo(() => {
    const anchor = props.record.recordingStartedAt ?? props.record.startedAt;
    const ms = new Date(anchor).getTime();
    return Number.isFinite(ms) ? ms : null;
  });
  // New segments grow the content; opening the tab sizes the scroller.
  createResizeObserver(
    () => [scroller(), content()],
    () => {
      const element = scroller();
      if (element && atEnd) element.scrollTop = element.scrollHeight;
    }
  );
  return (
    <div
      ref={setScroller}
      class="h-full min-h-0 flex-1 overflow-y-auto px-3"
      onScroll={(event) => {
        const element = event.currentTarget;
        atEnd =
          element.scrollHeight - element.scrollTop - element.clientHeight <
          END_SLACK_PX;
      }}
    >
      <div ref={setContent}>
        <CallTranscript.Root
          transcript={props.record.transcript}
          record={props.record}
          timelineStartMs={timelineStartMs()}
          scrollElement={scroller()}
          active
        >
          <CallTranscript.ScrollArea>
            <CallTranscript.Content />
          </CallTranscript.ScrollArea>
        </CallTranscript.Root>
      </div>
    </div>
  );
}
