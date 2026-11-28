import { t } from '@app/lib/i18n';
import { type JSX, Show } from 'solid-js';
import { useCallContext } from '../CallContext';

/** Privacy information shown with the recording and transcription notice. */
export const RECORDING_PRIVACY_URL = 'https://fintaro.ai/datenschutz';

/**
 * Tells everyone that the call is recorded and transcribed. Shown only when
 * the service reports `recordingEnabled === true`; the pre-join page passes
 * the meeting lookup's value and the call passes the token's (see
 * `CallInCallRecordingNotice`), so both read one flag from the service.
 */
export function RecordingNotice(props: {
  recordingEnabled: boolean | undefined;
  class?: string;
}): JSX.Element {
  return (
    <Show when={props.recordingEnabled === true}>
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
