import { t } from '@app/lib/i18n';
import { type JSX, Show } from 'solid-js';
import { useCallContext } from '../CallContext';
import { isRecordingNoticeVisible } from '../recording-notice-state';

/** Privacy information shown with the recording and transcription notice. */
export const RECORDING_PRIVACY_URL = 'https://fintaro.ai/datenschutz';

/**
 * Tells everyone that the call is recorded and transcribed. Shown unless the
 * service explicitly reports `recordingEnabled: false`; a missing value (older
 * server, load error) keeps it visible. The pre-join page passes the meeting
 * lookup's value and the call passes the token's (see
 * `CallInCallRecordingNotice`).
 */
export function RecordingNotice(props: {
  recordingEnabled: boolean | undefined;
  class?: string;
}): JSX.Element {
  return (
    <Show when={isRecordingNoticeVisible(props.recordingEnabled)}>
      <p data-recording-notice role="note" class={props.class}>
        {t('calls.recordingNotice')}{' '}
        <a
          href={RECORDING_PRIVACY_URL}
          target="_blank"
          rel="noopener noreferrer"
          class="underline focus-visible:outline-2 focus-visible:outline-accent"
        >
          {t('calls.recordingPrivacyLink')}
        </a>
      </p>
    </Show>
  );
}

/** Stays visible for everyone in the call while it is recorded. */
export function CallInCallRecordingNotice(): JSX.Element {
  const call = useCallContext();
  return (
    <RecordingNotice
      recordingEnabled={call.recordingEnabled()}
      class="max-w-lg px-4 text-center text-xs text-ink-muted"
    />
  );
}
