import { fireAndForget } from '@core/util/fireAndForget';
import SpeakerHighIcon from '@icon/system/regular/speaker-high.svg';
import { Button } from '@ui';
import { createSignal, onCleanup, Show } from 'solid-js';
import type { DemoLocale } from '../store/types';
import { createNarration } from '../voice/narration';
import { pilotMeeting } from './scenario';

/** Only the indexed sample line can reach a local voice, never a draft. */
export function Playback(props: { index: number; locale: DemoLocale }) {
  const say = (de: string, en: string) => (props.locale === 'de' ? de : en);
  const narration = createNarration();
  const [playing, setPlaying] = createSignal(false);
  const [unavailable, setUnavailable] = createSignal(false);
  let request = 0;

  const stop = () => {
    request++;
    if (narration.enabled()) narration.setEnabled(false);
    setPlaying(false);
  };
  onCleanup(stop);

  async function play() {
    const id = ++request;
    const language = props.locale;
    const text = pilotMeeting(language)[props.index]?.text;
    if (!text) return;
    setUnavailable(false);
    setPlaying(true);
    try {
      const supported = await narration.available(language);
      if (request !== id) return;
      if (!supported) {
        setUnavailable(true);
        return;
      }
      narration.setEnabled(true);
      const ok = await narration.speak(text, language);
      if (request === id) setUnavailable(!ok);
    } catch {
      if (request === id) setUnavailable(true);
    } finally {
      if (request === id) stop();
    }
  }

  return (
    <div class="flex flex-wrap items-center gap-1">
      <Button
        data-testid="meeting-read-aloud"
        variant="ghost"
        size="sm"
        aria-pressed={playing()}
        onClick={() => {
          if (playing()) stop();
          else fireAndForget(play(), 'meeting-sample-audio');
        }}
      >
        <SpeakerHighIcon class="size-4" />
        {playing()
          ? say('Audio stoppen', 'Stop audio')
          : say('Letzten Demotext vorlesen', 'Read latest sample aloud')}
      </Button>
      <Show when={unavailable()}>
        <span role="status" class="text-xs text-ink-muted">
          {say('Keine lokale Stimme verfügbar.', 'No local voice available.')}
        </span>
      </Show>
    </div>
  );
}
