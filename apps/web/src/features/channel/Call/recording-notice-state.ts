import { createSignal } from 'solid-js';

/**
 * The active call's `recordingEnabled` flag from its token. `undefined` means
 * unknown (older server, nothing loaded yet) and is not the same as `false`:
 * only an explicit `false` from the service hides the notice.
 */
export function createRecordingNoticeState() {
  const [recordingEnabled, setRecordingEnabled] = createSignal<
    boolean | undefined
  >(undefined);
  return {
    recordingEnabled,
    set: (value: boolean | undefined) => setRecordingEnabled(value),
    reset: () => setRecordingEnabled(undefined),
  };
}

export type RecordingNoticeState = ReturnType<
  typeof createRecordingNoticeState
>;

/** The notice is shown unless the service explicitly reports `false`. */
export function isRecordingNoticeVisible(
  recordingEnabled: boolean | undefined
): boolean {
  return recordingEnabled !== false;
}
