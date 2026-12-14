import { fireAndForget } from '@core/util/fireAndForget';
import MicrophoneIcon from '@icon/system/regular/microphone.svg';
import { Button } from '@ui';
import { createSignal, onCleanup, onMount, Show } from 'solid-js';
import type { DemoLocale } from '../store/types';
import { createVoiceInputState } from '../voice/create-voice-input';
import { VoiceWaveform } from '../voice/voice-button';

/**
 * Mounted only after opening the local test. Check the files first:
 * voice.start() would ask for the microphone while loading the model.
 * Unmounting disposes the input, including a pending permission request.
 */
export default function VoiceTest(props: {
  locale: DemoLocale;
  onDraft: (text: string) => void;
  onClose: () => void;
}) {
  const say = (de: string, en: string) => (props.locale === 'de' ? de : en);
  const [requesting, setRequesting] = createSignal(false);
  const [finishing, setFinishing] = createSignal(false);
  const [failed, setFailed] = createSignal(false);
  let alive = true;
  let finalText = '';
  let timeout: ReturnType<typeof setTimeout> | undefined;
  let folder: HTMLInputElement | undefined;

  const voice = createVoiceInputState({
    options: () => ({ language: props.locale }),
    onFinal: ({ text }) => {
      if (!alive || !text.trim()) return;
      if (finishing()) {
        finalText ||= text.trim();
        return;
      }
      clearTimeout(timeout);
      voice.cancel();
      props.onDraft(text.trim());
      props.onClose();
    },
  });
  const listening = () => voice.state() === 'listening';
  const missingFiles = () =>
    voice.error()?.kind === 'no-model' ||
    voice.error()?.kind === 'incomplete-model';

  async function prepare(load: () => Promise<boolean>) {
    setFailed(false);
    try {
      await load();
    } catch {
      if (alive) setFailed(true);
    }
  }

  const retryable = () =>
    Boolean(voice.engine()) &&
    (voice.error()?.kind === 'microphone-denied' ||
      voice.error()?.kind === 'no-microphone');
  const canStart = () => voice.state() === 'ready' || retryable();

  function microphoneLabel() {
    if (requesting())
      return say('Warten auf Freigabe …', 'Waiting for permission…');
    if (retryable()) return say('Mikrofon erneut testen', 'Retry microphone');
    return say('Mikrofon freigeben', 'Enable microphone');
  }

  // stop() closes the microphone immediately and waits for the decoder.
  // Cancelling or revoking unmounts the test and drops any late result.
  async function finish() {
    if (!alive || !listening() || finishing()) return;
    clearTimeout(timeout);
    setFinishing(true);
    try {
      await voice.stop();
      if (!alive) return;
      if (finalText) props.onDraft(finalText);
      props.onClose();
    } catch {
      if (!alive) return;
      voice.cancel();
      setFailed(true);
      setFinishing(false);
    }
  }

  function flush() {
    fireAndForget(finish(), 'meeting-voice-finish');
  }

  async function start() {
    if (requesting() || finishing() || !canStart()) return;
    finalText = '';
    setFailed(false);
    setRequesting(true);
    try {
      const opened = await voice.start();
      if (!alive) return;
      if (opened) {
        timeout = setTimeout(flush, 15_000);
      } else {
        setFailed(true);
      }
    } catch {
      if (alive) setFailed(true);
    } finally {
      if (alive) setRequesting(false);
    }
  }

  onMount(() => {
    fireAndForget(prepare(voice.load), 'meeting-voice-model');
  });
  onCleanup(() => {
    alive = false;
    finalText = '';
    clearTimeout(timeout);
    voice.cancel();
  });

  return (
    <div
      data-testid="meeting-voice-test"
      data-state={voice.state()}
      class="flex flex-col gap-2 rounded-xl bg-ink/5 p-3 text-sm"
    >
      <div class="flex items-center justify-between gap-2">
        <strong class="font-medium">
          {say('Lokaler Sprachtest', 'Local voice test')}
        </strong>
        <Button
          data-testid="meeting-voice-cancel"
          variant="ghost"
          size="sm"
          onClick={props.onClose}
        >
          {say('Abbrechen', 'Cancel')}
        </Button>
      </div>
      <p class="text-xs leading-5 text-ink-muted">
        {say(
          'Nur Ihre eigene Stimme testen. Ein Beispielsatz wird auf diesem Gerät zum Entwurf. Das Mikrofon schließt nach einem Satz oder spätestens nach 15 Sekunden.',
          'Test only your own voice. One sample sentence becomes a draft on this device. The microphone closes after one sentence or 15 seconds, whichever comes first.'
        )}
      </p>
      <div role="status">
        <Show when={voice.state() === 'loading'}>
          {say(
            'Lokales Sprachmodell wird geladen',
            'Loading local speech model'
          )}
          {' · '}
          {Math.round((voice.progress()?.ratio ?? 0) * 100)}%
        </Show>
        <Show when={missingFiles()}>
          {say(
            'Lokales Sprachmodell fehlt. Wählen Sie den Ordner models/voice oder tippen Sie Ihren Beitrag.',
            'Local speech model missing. Choose the models/voice folder or type a contribution.'
          )}
        </Show>
        <Show
          when={!requesting() && !missingFiles() && (failed() || voice.error())}
        >
          {say(
            'Sprachtest nicht verfügbar. Prüfen Sie Mikrofon und Freigabe oder tippen Sie Ihren Beitrag.',
            'Voice test unavailable. Check your microphone and permissions or type a contribution.'
          )}
        </Show>
        <Show when={finishing()}>
          {say('Satz wird verarbeitet …', 'Finishing the sentence…')}
        </Show>
        <Show when={listening() && !finishing()}>
          <div class="flex flex-wrap items-center gap-2 text-sm">
            <VoiceWaveform
              levels={voice.levels()}
              speaking={voice.speaking()}
            />
            {voice.partial()?.text || say('Mikrofon aktiv', 'Microphone on')}
          </div>
        </Show>
      </div>
      <Show when={missingFiles()}>
        <input
          type="file"
          class="hidden"
          multiple
          aria-label={say('Modellordner', 'Model folder')}
          ref={(element) => {
            element.setAttribute('webkitdirectory', '');
            folder = element;
          }}
          onChange={(event) => {
            const files = Array.from(event.currentTarget.files ?? []);
            event.currentTarget.value = '';
            if (files.length) {
              fireAndForget(
                prepare(() => voice.useFolderFiles(files)),
                'meeting-voice-folder'
              );
            }
          }}
        />
        <Button
          variant="secondary"
          onClick={() => {
            if (voice.canPickFolder) {
              fireAndForget(
                prepare(voice.chooseFolder),
                'meeting-voice-folder'
              );
            } else {
              folder?.click();
            }
          }}
        >
          {say('Modellordner wählen', 'Choose model folder')}
        </Button>
      </Show>
      <Show when={listening() && !finishing()}>
        <Button
          data-testid="meeting-voice-finish"
          variant="accent"
          onClick={flush}
        >
          {say('Satz abschließen', 'Finish sentence')}
        </Button>
      </Show>
      <Show when={canStart() && !finishing()}>
        <Button
          data-testid="meeting-voice-start"
          variant="accent"
          disabled={requesting()}
          onClick={() => fireAndForget(start(), 'meeting-voice-test')}
        >
          <MicrophoneIcon class="size-4" />
          {microphoneLabel()}
        </Button>
      </Show>
    </div>
  );
}
