// Turns the figure's voice on and off. Off says so in words: a visitor who
// hears nothing has to find it.
import { t } from '@app/lib/i18n';
import SpeakerHighIcon from '@icon/system/regular/speaker-high.svg';
import SpeakerSlashIcon from '@icon/system/regular/speaker-slash.svg';
import { Button } from '@ui';
import { Show } from 'solid-js';
import { useExplainVoice } from '../../ui/explain-voice';

export function SoundButton() {
  const voice = useExplainVoice();
  return (
    <Show
      when={voice.audible()}
      fallback={
        <Button variant="ghost" size="sm" onClick={voice.toggle}>
          <SpeakerSlashIcon class="size-4 shrink-0" />
          {t('demo.showSoundOn')}
        </Button>
      }
    >
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={t('demo.showSoundOff')}
        tooltip={t('demo.showSoundOff')}
        onClick={voice.toggle}
      >
        <SpeakerHighIcon class="size-4 shrink-0" />
      </Button>
    </Show>
  );
}
