import { isDictationAvailable } from '@app/features/dictation/availability';
import {
  AudioRecorder,
  audioRecorder,
} from '@app/features/dictation/browser/audio-recorder';
import { createRecordedDictation } from '@app/features/dictation/primitives/create-recorded-dictation';
import { t } from '@app/lib/i18n';
import { fireAndForget } from '@core/util/fireAndForget';
import CircleNotchIcon from '@icon/system/regular/circle-notch.svg';
import MicrophoneIcon from '@icon/system/regular/microphone.svg';
import StopIcon from '@icon/system/regular/stop.svg';
import { Telemetry } from '@macro-inc/observability';
import { transcribeAudio } from '@queries/dictation/transcribe';
import { Match, Show, Switch } from 'solid-js';
import { useIsWorkspacePreview } from '../../primitives/preview';

/**
 * The microphone beside a chat input (the original's `SprachKnopf`): a press
 * records through Macro's dictation, a second press stops it, and the
 * transcript goes to `onText` (the chat sends it). Hidden where dictation is
 * not offered, as the original hid it without speech input.
 */
export function VoiceButton(props: { onText: (text: string) => void }) {
  // A miniature of the page never records.
  const preview = useIsWorkspacePreview();
  const language = navigator.language || 'de-DE';
  const dictation = createRecordedDictation({
    supported:
      !preview && isDictationAvailable() && AudioRecorder.isSupported(),
    startTrace: () => Telemetry.span('workspace.chat.dictation'),
    createRecorder: (callbacks) => audioRecorder.createSession(callbacks),
    transcribe: (audio, signal, trace) =>
      transcribeAudio(audio, language, signal, trace),
    onConfirm: (text) => props.onText(text),
  });
  const listening = () => dictation.phase() === 'listening';
  const busy = () =>
    dictation.phase() === 'starting' || dictation.phase() === 'finishing';

  const press = () => {
    if (listening() || dictation.phase() === 'review') {
      fireAndForget(dictation.confirm(), 'workspace-chat');
      return;
    }
    fireAndForget(dictation.start(), 'workspace-chat');
  };

  return (
    <Show when={dictation.phase() !== 'unavailable'}>
      <button
        type="button"
        onClick={press}
        disabled={busy()}
        class="ws-btn shrink-0 !px-2.5"
        classList={{ '!border-ws-warn !text-ws-warn': listening() }}
        aria-label={
          listening() ? t('workspaceChat.voiceStop') : t('workspaceChat.voice')
        }
        title={dictation.message() || t('workspaceChat.voice')}
      >
        <Switch fallback={<MicrophoneIcon class="size-[17px]" />}>
          <Match when={busy()}>
            <CircleNotchIcon class="size-[17px] animate-spin" />
          </Match>
          <Match when={listening()}>
            <StopIcon class="ws-pulse size-[17px]" />
          </Match>
        </Switch>
      </button>
    </Show>
  );
}
