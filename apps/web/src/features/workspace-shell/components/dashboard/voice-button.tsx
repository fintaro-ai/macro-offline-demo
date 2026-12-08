/**
 * Speaking instead of typing (the original's `SprachKnopf`), through the
 * browser's own speech recognition, as the original falls back to without a
 * transcription server. Where the browser has none, the button stays in place
 * but inert, with a hint.
 */
import { formatLocale, t } from '@app/lib/i18n';
import MicrophoneIcon from '@icon/system/regular/microphone.svg';
import StopIcon from '@icon/system/regular/stop.svg';
import { Tooltip } from '@ui/components/Tooltip';
import { cn } from '@ui/utils/classname';
import { createSignal, onCleanup, Show } from 'solid-js';

type Recognition = {
  lang: string;
  interimResults: boolean;
  onresult:
    | ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void)
    | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start(): void;
  stop(): void;
};

type RecognitionConstructor = new () => Recognition;

function recognitionConstructor(): RecognitionConstructor | undefined {
  const w = window as unknown as {
    SpeechRecognition?: RecognitionConstructor;
    webkitSpeechRecognition?: RecognitionConstructor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

export function VoiceButton(props: {
  onText: (text: string) => void;
  large?: boolean;
}) {
  const Recognizer = recognitionConstructor();
  const [listening, setListening] = createSignal(false);
  let recognition: Recognition | undefined;

  function start() {
    if (!Recognizer) return;
    const r = new Recognizer();
    r.lang = formatLocale();
    r.interimResults = false;
    r.onresult = (e) =>
      props.onText(
        Array.from(e.results)
          .map((x) => x[0]?.transcript ?? '')
          .join(' ')
      );
    r.onend = () => setListening(false);
    r.onerror = () => setListening(false);
    r.start();
    recognition = r;
    setListening(true);
  }

  function stop() {
    recognition?.stop();
    setListening(false);
  }

  onCleanup(() => recognition?.stop());

  const label = () => {
    if (!Recognizer) return t('workspaceDashboard.voiceUnsupported');
    return listening()
      ? t('workspaceDashboard.voiceStop')
      : t('workspaceDashboard.voiceStart');
  };
  const iconClass = () => (props.large ? 'size-[22px]' : 'size-[17px]');

  return (
    <Tooltip.Root>
      <Tooltip.Trigger
        as="button"
        type="button"
        class={cn(
          'ws-btn shrink-0',
          props.large ? '!size-14 justify-center !rounded-full' : '!px-2.5',
          listening() && '!border-ws-warn !text-ws-warn',
          !Recognizer && 'opacity-60'
        )}
        aria-label={label()}
        aria-disabled={!Recognizer}
        onClick={() => (listening() ? stop() : start())}
      >
        <Show
          when={listening()}
          fallback={<MicrophoneIcon class={iconClass()} />}
        >
          <StopIcon class={cn(iconClass(), 'ws-pulse')} />
        </Show>
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content>{label()}</Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}
